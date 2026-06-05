import { db } from "@/lib/db";
import { fetchWithProxy, ProxyRow } from "@/lib/proxy";

export const PROXY_CHECK_URL = "http://ip-api.com/json/?fields=61439";

type ProxyCheckResponse = {
  status?: string;
  message?: string;
  query?: string;
  country?: string;
  city?: string;
  isp?: string;
  org?: string;
};

export type ProxyCheckResult = {
  ok: boolean;
  message: string;
  ip?: string;
  country?: string;
  city?: string;
  isp?: string;
};

export async function testProxy(proxy: ProxyRow): Promise<ProxyCheckResult> {
  try {
    const res = await fetchWithProxy(
      PROXY_CHECK_URL,
      {
        headers: { "User-Agent": "panelrbx-proxy-check/1.0" },
      },
      proxy
    );
    const data = (await res.json().catch(() => null)) as ProxyCheckResponse | null;

    if (!res.ok) {
      return { ok: false, message: `HTTP ${res.status}` };
    }
    if (!data) {
      return { ok: false, message: "Response bukan JSON valid" };
    }
    if (data.status === "fail" || !data.query || data.query.toLowerCase() === "unknown") {
      return { ok: false, message: data.message || "IP proxy tidak terdeteksi" };
    }

    return {
      ok: true,
      message: data.query,
      ip: data.query,
      country: data.country || "",
      city: data.city || "",
      isp: data.isp || data.org || "",
    };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error) };
  }
}

export async function saveProxyResult(proxy: ProxyRow, result: ProxyCheckResult) {
  if (result.ok) {
    await db.execute(
      "UPDATE proxies SET is_active=1, last_check_ok=1, checked_at=NOW(), proxy_country=? WHERE id=?",
      [result.country || proxy.proxy_country || null, proxy.id]
    );
    return;
  }

  await db.execute("UPDATE proxies SET is_active=0, last_check_ok=0, checked_at=NOW() WHERE id=?", [proxy.id]);
}
