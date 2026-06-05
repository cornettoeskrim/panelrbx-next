import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

type AccountRow = {
  username: string;
  package: string | null;
  expires_at: string | null;
  is_active: number;
  is_expired: number;
};

type CookieRow = {
  roblox_username: string | null;
  roblox_user_id: string | number | null;
  display_name: string | null;
  avatar: string | null;
  balance: number | null;
  is_premium: number | null;
};

type StatRow = {
  total_orders: number | null;
  total_success: number | null;
  total_failed: number | null;
  total_robux: number | null;
  today_success: number | null;
  today_robux: number | null;
};

export async function GET() {
  const session = await getSessionUser();

  if (!session) {
    return NextResponse.json(
      { status: false, message: "Belum login" },
      { status: 401 }
    );
  }

  const [accountRows] = await db.execute(
    `SELECT username, package, expires_at, is_active,
            (expires_at IS NOT NULL AND expires_at < NOW()) AS is_expired
     FROM users
     WHERE username = ?
     LIMIT 1`,
    [session.username]
  );
  const account = (accountRows as AccountRow[])[0];

  if (!account) {
    return NextResponse.json(
      { status: false, message: "User tidak ditemukan" },
      { status: 404 }
    );
  }

  if (Number(account.is_expired) === 1 && Number(account.is_active) === 1) {
    await db.execute("UPDATE users SET is_active=0 WHERE username=?", [session.username]);
    account.is_active = 0;
  }

  const [cookieRows] = await db.execute(
    `SELECT roblox_username, roblox_user_id, display_name, avatar, balance, is_premium
     FROM cookies
     WHERE panel_username = ?
     LIMIT 1`,
    [session.username]
  );
  const cookie = (cookieRows as CookieRow[])[0] || null;

  const [statRows] = await db.execute(
    `SELECT
        COUNT(*) AS total_orders,
        SUM(status = 1) AS total_success,
        SUM(status = 0) AS total_failed,
        COALESCE(SUM(CASE WHEN status=1 THEN price END),0) AS total_robux,
        SUM(status=1 AND DATE(created_at)=CURDATE()) AS today_success,
        COALESCE(SUM(CASE WHEN status=1 AND DATE(created_at)=CURDATE() THEN price END),0) AS today_robux
     FROM orders
     WHERE panel_username = ?`,
    [session.username]
  );
  const stat = (statRows as StatRow[])[0] || {};

  return NextResponse.json({
    status: true,
    account: {
      username: account.username,
      role: session.role,
      package: account.package,
      expires_at: account.expires_at,
      is_active: Number(account.is_active) === 1,
      is_expired: Number(account.is_expired) === 1,
      locked: Number(account.is_active) !== 1 || Number(account.is_expired) === 1,
    },
    roblox: {
      username: cookie?.roblox_username || "-",
      user_id: cookie?.roblox_user_id || null,
      display_name: cookie?.display_name || "-",
      avatar: cookie?.avatar || "",
      balance: Number(cookie?.balance || 0),
      is_premium: Number(cookie?.is_premium || 0) === 1,
      has_cookie: Boolean(cookie),
    },
    stats: {
      total_orders: Number(stat.total_orders || 0),
      total_success: Number(stat.total_success || 0),
      total_failed: Number(stat.total_failed || 0),
      total_robux: Number(stat.total_robux || 0),
      today_success: Number(stat.today_success || 0),
      today_robux: Number(stat.today_robux || 0),
    },
  });
}
