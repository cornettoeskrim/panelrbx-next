import { db } from "@/lib/db";
import { ProxyRow } from "@/lib/proxy";
import { saveProxyResult, testProxy } from "@/lib/proxy-check";

const WEBSHARE_PROXY_LIST_URL = "https://proxy.webshare.io/api/v2/proxy/list/";
const WEBSHARE_GATEWAY_HOST = "p.webshare.io";
const WEBSHARE_GATEWAY_PORT = 80;

type WebshareProxy = {
  id?: string;
  username?: string;
  password?: string;
  proxy_address?: string;
  port?: number;
  country_code?: string;
  city_name?: string;
};

type WebshareListResponse = {
  next?: string | null;
  results?: WebshareProxy[];
};

export type WebshareSyncResult = {
  fetched: number;
  inserted: number;
  updated: number;
  checked: number;
  ok: number;
  fail: number;
};

function asProxyRow(row: ProxyRow) {
  return row;
}

function webshareUsername(baseUsername: string, sequence: number) {
  if (/-\d+$/.test(baseUsername)) return baseUsername;
  return `${baseUsername}-${sequence}`;
}

async function upsertWebshareProxy(item: WebshareProxy, sequence: number) {
  const host = WEBSHARE_GATEWAY_HOST;
  const port = WEBSHARE_GATEWAY_PORT;
  const baseUsername = String(item.username || "").trim();
  const username = baseUsername ? webshareUsername(baseUsername, sequence) : null;
  const password = String(item.password || "").trim() || null;
  const country = String(item.country_code || "").trim() || null;
  const city = String(item.city_name || "").trim();

  if (!username || !password) return { row: null, inserted: false };

  const labelParts = ["Webshare"];
  if (country) labelParts.push(country);
  if (city) labelParts.push(city);
  const label = `${labelParts.join(" ")} ${host}:${port}`;

  const [existingRows] = await db.execute(
    `SELECT *
     FROM proxies
     WHERE COALESCE(proxy_user, '') IN (?, ?)
     LIMIT 1`,
    [username, baseUsername]
  );
  const existing = (existingRows as ProxyRow[])[0];

  if (existing) {
    await db.execute(
      `UPDATE proxies
       SET label=?, proxy_host=?, proxy_port=?, proxy_type='http', proxy_user=?, proxy_pass=?, proxy_country=COALESCE(?, proxy_country)
       WHERE id=?`,
      [label, host, port, username, password, country, existing.id]
    );

    const [rows] = await db.execute("SELECT * FROM proxies WHERE id=? LIMIT 1", [existing.id]);
    return { row: asProxyRow((rows as ProxyRow[])[0]), inserted: false };
  }

  const [result] = await db.execute(
    `INSERT INTO proxies
      (label, proxy_host, proxy_port, proxy_type, proxy_user, proxy_pass, proxy_country, is_active)
     VALUES (?, ?, ?, 'http', ?, ?, ?, 1)`,
    [label, host, port, username, password, country]
  );
  const id = Number((result as { insertId: number }).insertId);
  const [rows] = await db.execute("SELECT * FROM proxies WHERE id=? LIMIT 1", [id]);
  return { row: asProxyRow((rows as ProxyRow[])[0]), inserted: true };
}

export async function syncWebshareProxies(apiKey: string, limit = 100, checkAfterImport = true): Promise<WebshareSyncResult> {
  const result: WebshareSyncResult = {
    fetched: 0,
    inserted: 0,
    updated: 0,
    checked: 0,
    ok: 0,
    fail: 0,
  };

  const safeLimit = Math.min(Math.max(limit, 1), 500);
  await db.execute(
    "UPDATE proxies SET proxy_host=?, proxy_port=? WHERE proxy_host=?",
    [WEBSHARE_GATEWAY_HOST, WEBSHARE_GATEWAY_PORT, "p.webshare"]
  );
  await db.execute(
    "UPDATE proxies SET label=SUBSTRING_INDEX(label, ' via ', 1) WHERE proxy_host=? AND label LIKE ?",
    [WEBSHARE_GATEWAY_HOST, "% via %"]
  );

  let nextUrl: string | null = `${WEBSHARE_PROXY_LIST_URL}?mode=backbone&page=1&page_size=${Math.min(safeLimit, 100)}`;

  while (nextUrl && result.fetched < safeLimit) {
    const res = await fetch(nextUrl, {
      cache: "no-store",
      headers: {
        Authorization: `Token ${apiKey}`,
      },
    });
    const data = (await res.json().catch(() => null)) as WebshareListResponse | { detail?: string } | null;

    if (!res.ok || !data || !("results" in data)) {
      const detail = data && "detail" in data ? data.detail : "";
      throw new Error(detail || `Webshare HTTP ${res.status}`);
    }

    for (const item of data.results || []) {
      if (result.fetched >= safeLimit) break;
      result.fetched++;

      const saved = await upsertWebshareProxy(item, result.fetched);
      if (!saved.row) continue;
      if (saved.inserted) result.inserted++;
      else result.updated++;

      if (checkAfterImport) {
        const check = await testProxy(saved.row);
        await saveProxyResult(saved.row, check);
        result.checked++;
        if (check.ok) result.ok++;
        else result.fail++;
      }
    }

    nextUrl = data.next || null;
  }

  return result;
}
