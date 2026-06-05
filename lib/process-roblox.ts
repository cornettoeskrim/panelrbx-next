import { db } from "@/lib/db";
import { fetchWithProxy, getStickyProxy, markProxyFailed, proxyLabel, ProxyRow } from "@/lib/proxy";

type CookieRow = {
  cookie: string;
  roblox_username: string | null;
};

type GamepassInfo = {
  Name: string;
  PriceInRobux: number;
  ProductId: number;
  TargetId: number;
  Creator: {
    Id?: number;
    Name: string;
  };
};

type RbxResult = {
  body: string;
  headers: Headers;
  error: string;
  status: number;
};

function headerValue(headers: Headers, name: string) {
  return headers.get(name) || "";
}

function csrfLooksValid(token: string) {
  return token.trim().length >= 8;
}

function slug(text: string) {
  return text.trim().replace(/\s+/g, "-");
}

function gamepassId(input: string) {
  const match = input.match(/game-pass\/(\d+)/i);
  return match?.[1] || input.replace(/[^0-9]/g, "");
}

function processLog(tag: string, message: string) {
  console.log(`[${new Date().toISOString()}] [PROCESS][${tag}] ${message}`);
}

async function rbxRequest(
  url: string,
  cookie: string,
  init: RequestInit = {},
  proxy: ProxyRow | null = null
): Promise<RbxResult> {
  try {
    const headers = new Headers(init.headers);
    headers.set("User-Agent", "Mozilla/5.0");
    headers.set("Cookie", `.ROBLOSECURITY=${cookie}`);
    const res = await fetchWithProxy(url, {
      ...init,
      headers,
      cache: "no-store",
    }, proxy);

    return {
      body: await res.text(),
      headers: res.headers,
      error: "",
      status: res.status,
    };
  } catch (error) {
    return {
      body: "",
      headers: new Headers(),
      error: error instanceof Error ? error.message : String(error),
      status: 0,
    };
  }
}

async function getCsrfWithProxy(cookie: string, proxy: ProxyRow | null) {
  const res = await rbxRequest("https://auth.roblox.com/v2/logout", cookie, {
    method: "POST",
  }, proxy);
  const token = headerValue(res.headers, "x-csrf-token");
  return csrfLooksValid(token) ? token : "";
}

async function ensureOrdersProxyColumn() {
  try {
    await db.execute("ALTER TABLE orders ADD COLUMN proxy_label VARCHAR(255) DEFAULT NULL");
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!message.toLowerCase().includes("duplicate")) throw error;
  }
}

export async function processGamepass(panelUsername: string, url: string) {
  processLog("START", `User: ${panelUsername} | URL: ${url}`);
  const id = gamepassId(url);
  if (!id) {
    processLog("FAIL", `Invalid gamepass | User: ${panelUsername} | URL: ${url}`);
    return { status: false, link: url, message: "Invalid Gamepass" };
  }
  await ensureOrdersProxyColumn();

  const [cookieRows] = await db.execute(
    "SELECT cookie, roblox_username FROM cookies WHERE panel_username=? LIMIT 1",
    [panelUsername]
  );
  const cookieRow = (cookieRows as CookieRow[])[0];
  if (!cookieRow?.cookie) {
    processLog("FAIL", `Input cookie dulu | User: ${panelUsername}`);
    return { status: false, message: "Input Cookie Dulu" };
  }

  const infoRes = await fetch(
    `https://apis.roblox.com/game-passes/v1/game-passes/${id}/product-info`,
    { cache: "no-store" }
  );
  const info = (await infoRes.json().catch(() => null)) as GamepassInfo | null;
  if (!info || !info.ProductId) {
    processLog("FAIL", `Invalid gamepass info | User: ${panelUsername} | GP ID: ${id}`);
    return { status: false, link: url, message: "Invalid Gamepass" };
  }

  let price = Number(info.PriceInRobux || 0);
  const link = `https://www.roblox.com/game-pass/${info.TargetId}/${slug(info.Name)}`;
  const seller = info.Creator?.Name || "-";
  const sellerId = Number(info.Creator?.Id || 0);
  const stickyProxy = await getStickyProxy(panelUsername);
  const proxy = proxyLabel(stickyProxy);
  processLog(
    "PROXY",
    `${proxy === "none" ? "Tidak ada proxy aktif - request langsung" : `Menggunakan ${proxy}`} | User: ${panelUsername} | Stock: ${
      cookieRow.roblox_username || "-"
    }`
  );
  processLog("GAMEPASS", `GP ID: ${id} | Product ID: ${info.ProductId} | Seller: ${seller} | Price: ${price}`);

  const [recentRows] = await db.execute(
    `SELECT id
     FROM orders
     WHERE panel_username = ?
       AND gamepass_link = ?
       AND status = 1
       AND created_at >= DATE_SUB(NOW(), INTERVAL 5 MINUTE)
     ORDER BY id DESC
     LIMIT 1`,
    [panelUsername, link]
  );
  if ((recentRows as Array<{ id: number }>).length > 0) {
    processLog("DUPLICATE", `Sudah diproses sebelumnya | User: ${panelUsername} | GP ID: ${id} | Proxy: ${proxy}`);
    return {
      status: true,
      link,
      seller,
      price,
      message: "Sudah diproses sebelumnya",
      duplicate: true,
      sender: cookieRow.roblox_username || "-",
      proxy,
    };
  }

  const subRes = await rbxRequest(
    "https://apis.roblox.com/subscriptions/v2/user/subscriptions?ProductType=Blackbird&ExpirationTimestampMsStart=1780060885960&ResultsPerPage=100",
    cookieRow.cookie,
    {},
    stickyProxy
  );
  const subData = JSON.parse(subRes.body || "{}");
  const discountTier =
    subData?.subscriptions?.find?.(
      (item: { productTypeMembershipDetails?: { robloxSubscriptionMembershipDetails?: { features?: { virtualTransactionDiscountTierId?: string } } } }) =>
        item.productTypeMembershipDetails?.robloxSubscriptionMembershipDetails?.features
          ?.virtualTransactionDiscountTierId
    )?.productTypeMembershipDetails?.robloxSubscriptionMembershipDetails?.features
      ?.virtualTransactionDiscountTierId;

  if (discountTier === "percent_10") price = Math.ceil(price * 0.9);
  if (discountTier === "percent_20") price = Math.ceil(price * 0.8);
  processLog("PREMIUM", discountTier ? `Diskon ${discountTier} | Expected price: ${price}` : `Tidak ada diskon | Expected price: ${price}`);

  const payload = {
    expectedCurrency: 1,
    expectedPrice: price,
    ...(sellerId ? { expectedSellerId: sellerId } : {}),
  };
  let csrf = await getCsrfWithProxy(cookieRow.cookie, stickyProxy);
  processLog("CSRF", csrf ? `Token didapat len=${csrf.length}` : "Token kosong, lanjut preflight purchase");
  const purchaseBody = JSON.stringify(payload);
  let purchase = await rbxRequest(
    `https://apis.roblox.com/game-passes/v1/game-passes/${info.ProductId}/purchase`,
    cookieRow.cookie,
    {
      method: "POST",
      body: purchaseBody,
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        Origin: "https://www.roblox.com",
        Referer: link,
        "X-CSRF-TOKEN": csrf,
      },
    },
    stickyProxy
  );

  let json = JSON.parse(purchase.body || "{}");
  let message = json?.errors?.[0]?.message || json?.reason || "Failed";
  processLog(
    "PURCHASE",
    `HTTP ${purchase.status} | Product ID: ${info.ProductId} | Proxy: ${proxy} | Payload: ${purchaseBody} | Response: ${purchase.body.slice(
      0,
      300
    )} | Message: ${message}`
  );
  const retryCsrf = headerValue(purchase.headers, "x-csrf-token");
  if (
    purchase.status === 403 &&
    String(message).toLowerCase().includes("xsrf token invalid") &&
    csrfLooksValid(retryCsrf)
  ) {
    csrf = retryCsrf;
    processLog("PURCHASE", `XSRF invalid, retry sekali dengan token len=${csrf.length} | Proxy: ${proxy}`);
    purchase = await rbxRequest(
      `https://apis.roblox.com/game-passes/v1/game-passes/${info.ProductId}/purchase`,
      cookieRow.cookie,
      {
        method: "POST",
        body: purchaseBody,
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Origin: "https://www.roblox.com",
          Referer: link,
          "X-CSRF-TOKEN": csrf,
        },
      },
      stickyProxy
    );
    json = JSON.parse(purchase.body || "{}");
    message = json?.errors?.[0]?.message || json?.reason || "Failed";
    processLog(
      "PURCHASE_RETRY",
      `HTTP ${purchase.status} | Product ID: ${info.ProductId} | Proxy: ${proxy} | Response: ${purchase.body.slice(0, 300)} | Message: ${message}`
    );
  }

  const ok = Boolean(json?.purchased);
  if (purchase.error && stickyProxy) {
    processLog("PROXY_FAIL", `Proxy ditandai gagal | Proxy: ${proxy} | Error: ${purchase.error}`);
    await markProxyFailed(stickyProxy.id);
  }
  if (ok) message = "Purchased";
  processLog(ok ? "SUCCESS" : "FAILED", `User: ${panelUsername} | GP ID: ${id} | Paid: ${price} RBX | Proxy: ${proxy} | Message: ${message}`);

  await db.execute(
    `INSERT INTO orders (panel_username, roblox_username, gamepass_link, seller, price, status, message, proxy_label)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      panelUsername,
      cookieRow.roblox_username || "",
      link,
      seller,
      price,
      ok ? 1 : 0,
      message,
      proxy,
    ]
  );

  return {
    status: ok,
    link,
    seller,
    price,
    message,
    sender: cookieRow.roblox_username || "-",
    proxy,
  };
}
