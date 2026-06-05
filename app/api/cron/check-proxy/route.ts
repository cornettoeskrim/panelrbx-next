import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { proxyLabel, ProxyRow } from "@/lib/proxy";
import { getAppSetting } from "@/lib/app-settings";
import { saveProxyResult, testProxy } from "@/lib/proxy-check";
import { syncWebshareProxies } from "@/lib/webshare";

export const dynamic = "force-dynamic";

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;
const LOCK_NAME = "panelrbx_check_proxy";

type LockRow = {
  locked: number | null;
};

function json(data: Record<string, unknown>, status = 200) {
  return NextResponse.json(data, { status });
}

function cronAuthorized(request: NextRequest) {
  const secret = process.env.CRON_SECRET || "";
  if (!secret) return false;

  const querySecret = request.nextUrl.searchParams.get("secret") || "";
  const bearer = request.headers.get("authorization") || "";
  return querySecret === secret || bearer === `Bearer ${secret}`;
}

async function fetchProxyBatch(limit: number, activeOnly: boolean) {
  const [rows] = await db.execute(
    `SELECT *
     FROM proxies
     WHERE ${activeOnly ? "is_active = 1" : "1 = 1"}
     ORDER BY checked_at IS NULL DESC, checked_at ASC, id ASC
     LIMIT ?`,
    [limit]
  );
  return rows as ProxyRow[];
}

export async function GET(request: NextRequest) {
  if (!process.env.CRON_SECRET) {
    return json({ status: false, message: "CRON_SECRET belum diset di environment" }, 500);
  }
  if (!cronAuthorized(request)) {
    return json({ status: false, message: "Unauthorized" }, 401);
  }

  const limitInput = Number(request.nextUrl.searchParams.get("limit") || DEFAULT_LIMIT);
  const limit = Math.min(Math.max(Number.isFinite(limitInput) ? limitInput : DEFAULT_LIMIT, 1), MAX_LIMIT);
  const activeOnly = request.nextUrl.searchParams.get("active_only") === "1";
  const syncWebshare = request.nextUrl.searchParams.get("sync_webshare") === "1";
  let lockAcquired = false;

  try {
    const [lockRows] = await db.execute("SELECT GET_LOCK(?, 0) AS locked", [LOCK_NAME]);
    lockAcquired = Number((lockRows as LockRow[])[0]?.locked || 0) === 1;
    if (!lockAcquired) {
      return json({ status: true, skipped: true, message: "Run sebelumnya masih berjalan" });
    }

    const webshareKey = syncWebshare ? await getAppSetting("webshare_api_key") : "";
    if (syncWebshare && !webshareKey) {
      return json({ status: false, message: "API key Webshare belum disimpan" }, 400);
    }

    const webshare = syncWebshare ? await syncWebshareProxies(webshareKey, limit, true) : null;
    const proxies = await fetchProxyBatch(limit, activeOnly);
    const results: Array<Record<string, unknown>> = [];

    for (const proxy of proxies) {
      const result = await testProxy(proxy);
      await saveProxyResult(proxy, result);

      results.push({
        id: proxy.id,
        label: proxyLabel(proxy),
        status: result.ok,
        message: result.message,
        ip: result.ip || "",
        country: result.country || "",
        city: result.city || "",
        isp: result.isp || "",
      });
    }

    return json({
      status: true,
      limit,
      include_inactive: !activeOnly,
      webshare,
      total: proxies.length,
      ok: results.filter((item) => item.status === true).length,
      fail: results.filter((item) => item.status === false).length,
      results,
    });
  } catch (error) {
    return json(
      {
        status: false,
        message: error instanceof Error ? error.message : String(error),
      },
      500
    );
  } finally {
    if (lockAcquired) {
      await db.execute("SELECT RELEASE_LOCK(?)", [LOCK_NAME]).catch(() => undefined);
    }
  }
}
