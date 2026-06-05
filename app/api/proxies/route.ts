import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { fetchWithProxy, ProxyRow } from "@/lib/proxy";
import { getAppSetting, maskSecret, setAppSetting } from "@/lib/app-settings";
import { syncWebshareProxies } from "@/lib/webshare";
import { saveProxyResult, testProxy } from "@/lib/proxy-check";

async function requireAdmin() {
  const session = await getSessionUser();
  return session?.role === "admin" ? session : null;
}

export async function GET() {
  const session = await requireAdmin();
  if (!session) {
    return NextResponse.json(
      { status: false, message: "Unauthorized" },
      { status: 401 }
    );
  }

  const [rows] = await db.execute(
    `SELECT id, label, proxy_host, proxy_port, proxy_type, proxy_user, proxy_pass,
            proxy_country, is_active, last_check_ok, checked_at, created_at
     FROM proxies
     ORDER BY id DESC`
  );

  const webshareKey = await getAppSetting("webshare_api_key");

  return NextResponse.json({
    status: true,
    data: rows,
    webshare: {
      configured: Boolean(webshareKey),
      masked_key: maskSecret(webshareKey),
    },
  });
}

export async function POST(req: NextRequest) {
  const session = await requireAdmin();
  if (!session) {
    return NextResponse.json(
      { status: false, message: "Unauthorized" },
      { status: 401 }
    );
  }

  const body = await req.json().catch(() => null);
  const action = String(body?.action || "");

  if (action === "add") {
    const host = String(body?.host || "").trim();
    const port = Number(body?.port || 0);
    const type = body?.type === "socks5" ? "socks5" : "http";
    const label = String(body?.label || `${host}:${port}`).trim();
    const user = String(body?.user || "").trim() || null;
    const pass = String(body?.pass || "").trim() || null;
    const country = String(body?.country || "").trim() || null;

    if (!host || !port) {
      return NextResponse.json(
        { status: false, message: "Host dan port wajib diisi" },
        { status: 400 }
      );
    }

    await db.execute(
      `INSERT INTO proxies
        (label, proxy_host, proxy_port, proxy_type, proxy_user, proxy_pass, proxy_country)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [label, host, port, type, user, pass, country]
    );

    return NextResponse.json({ status: true, message: "Proxy ditambahkan" });
  }

  if (action === "save_webshare_key") {
    const apiKey = String(body?.apiKey || "").trim();
    if (!apiKey) {
      return NextResponse.json(
        { status: false, message: "API key Webshare wajib diisi" },
        { status: 400 }
      );
    }

    await setAppSetting("webshare_api_key", apiKey);
    return NextResponse.json({
      status: true,
      message: "API key Webshare disimpan",
      webshare: { configured: true, masked_key: maskSecret(apiKey) },
    });
  }

  if (action === "import_webshare") {
    const savedKey = await getAppSetting("webshare_api_key");
    const apiKey = String(body?.apiKey || savedKey || "").trim();
    const limit = Number(body?.limit || 100);
    const check = Boolean(body?.check);

    if (!apiKey) {
      return NextResponse.json(
        { status: false, message: "Simpan API key Webshare dulu" },
        { status: 400 }
      );
    }

    if (String(body?.apiKey || "").trim()) {
      await setAppSetting("webshare_api_key", apiKey);
    }

    try {
      const result = await syncWebshareProxies(apiKey, limit, check);
      return NextResponse.json({
        status: true,
        message: check
          ? `Webshare sync selesai: ${result.inserted} baru, ${result.updated} update, ${result.ok} aktif, ${result.fail} gagal`
          : `Webshare import selesai: ${result.inserted} baru, ${result.updated} update`,
        result,
        webshare: { configured: true, masked_key: maskSecret(apiKey) },
      });
    } catch (error) {
      return NextResponse.json(
        {
          status: false,
          message: error instanceof Error ? error.message : "Gagal sync Webshare",
        },
        { status: 502 }
      );
    }
  }

  if (action === "check_all") {
    const limit = Math.min(Math.max(Number(body?.limit || 50), 1), 200);
    const activeOnly = Boolean(body?.activeOnly);
    const [rows] = await db.execute(
      `SELECT *
       FROM proxies
       WHERE ${activeOnly ? "is_active = 1" : "1 = 1"}
       ORDER BY checked_at IS NULL DESC, checked_at ASC, id ASC
       LIMIT ?`,
      [limit]
    );
    const proxies = rows as ProxyRow[];
    let ok = 0;
    let fail = 0;

    for (const proxy of proxies) {
      const result = await testProxy(proxy);
      await saveProxyResult(proxy, result);
      if (result.ok) ok++;
      else fail++;
    }

    return NextResponse.json({
      status: true,
      message: `Check selesai: ${ok} aktif, ${fail} gagal`,
      result: { total: proxies.length, ok, fail },
    });
  }

  if (action === "toggle") {
    const id = Number(body?.id || 0);
    await db.execute("UPDATE proxies SET is_active = 1 - is_active WHERE id=?", [id]);
    return NextResponse.json({ status: true, message: "Status diubah" });
  }

  if (action === "delete") {
    const id = Number(body?.id || 0);
    await db.execute("DELETE FROM proxies WHERE id=?", [id]);
    return NextResponse.json({ status: true, message: "Proxy dihapus" });
  }

  if (action === "test") {
    const id = Number(body?.id || 0);
    const [rows] = await db.execute("SELECT * FROM proxies WHERE id=? LIMIT 1", [id]);
    const proxy = (rows as ProxyRow[])[0];

    if (!proxy) {
      return NextResponse.json(
        { status: false, message: "Proxy tidak ditemukan" },
        { status: 404 }
      );
    }

    try {
      const res = await fetchWithProxy(
        "http://ip-api.com/json/?fields=61439",
        { headers: { "User-Agent": "panelrbx-proxy-test/1.0" } },
        proxy
      );
      const data = (await res.json()) as {
        status?: string;
        message?: string;
        query?: string;
        country?: string;
        city?: string;
        isp?: string;
      };

      if (!res.ok || data.status === "fail" || !data.query) {
        await db.execute(
          "UPDATE proxies SET is_active=0, last_check_ok=0, checked_at=NOW() WHERE id=?",
          [id]
        );
        return NextResponse.json({
          status: false,
          message: data.message || `HTTP ${res.status}`,
        });
      }

      await db.execute(
        "UPDATE proxies SET is_active=1, last_check_ok=1, checked_at=NOW(), proxy_country=? WHERE id=?",
        [data.country || proxy.proxy_country || null, id]
      );

      return NextResponse.json({
        status: true,
        message: `${data.query} | ${data.country || "-"}${data.city ? `, ${data.city}` : ""}${data.isp ? ` | ${data.isp}` : ""}`,
        ip: data.query,
        country: data.country || "",
      });
    } catch (error) {
      await db.execute(
        "UPDATE proxies SET is_active=0, last_check_ok=0, checked_at=NOW() WHERE id=?",
        [id]
      );
      return NextResponse.json({
        status: false,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return NextResponse.json(
    { status: false, message: "Action tidak valid" },
    { status: 400 }
  );
}
