import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function json(data: Record<string, unknown>, status = 200) {
  return NextResponse.json(data, { status });
}

function dateLabel(value: unknown) {
  if (!value) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

async function requireAdmin() {
  const user = await getSessionUser();
  if (!user) return { user: null, error: json({ status: false, message: "Belum login" }, 401) };
  if (user.role !== "admin") return { user: null, error: json({ status: false, message: "Akses ditolak" }, 403) };
  return { user, error: null };
}

export async function GET(request: NextRequest) {
  const admin = await requireAdmin();
  if (admin.error) return admin.error;

  await db.execute("UPDATE users SET is_active=0 WHERE is_active=1 AND expires_at IS NOT NULL AND expires_at < NOW()");

  const search = (request.nextUrl.searchParams.get("search") || "").trim();
  const page = Math.max(1, Number(request.nextUrl.searchParams.get("page") || 1));
  const limit = 20;
  const offset = (page - 1) * limit;
  const where = search ? "WHERE username LIKE ?" : "";
  const values = search ? [`%${search}%`] : [];

  const [countRows] = await db.execute(`SELECT COUNT(*) AS total FROM users ${where}`, values);
  const total = Number((countRows as Array<{ total: number }>)[0]?.total || 0);

  const [users] = await db.execute(
    `SELECT u.id, u.username, u.role, u.is_active, u.last_login, u.last_ip,
            u.package, u.expires_at,
            (SELECT COUNT(*) FROM orders o WHERE o.panel_username = u.username) AS total_orders,
            (SELECT COUNT(*) FROM orders o WHERE o.panel_username = u.username AND o.status = 1) AS success_orders,
            COALESCE((SELECT SUM(o.price) FROM orders o WHERE o.panel_username = u.username AND o.status = 1), 0) AS total_robux
     FROM users u
     ${where}
     ORDER BY u.id DESC
     LIMIT ? OFFSET ?`,
    [...values, limit, offset]
  );

  return json({
    status: true,
    data: users,
    total,
    page,
    limit,
    self: admin.user.username,
  });
}

export async function POST(request: NextRequest) {
  const admin = await requireAdmin();
  if (admin.error) return admin.error;

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const action = String(body.action || "");
  const username = String(body.username || "").trim();

  if (!username) return json({ status: false, message: "Username wajib" }, 400);

  if (action === "toggle_status") {
    if (username === admin.user.username) {
      return json({ status: false, message: "Tidak bisa menonaktifkan akun sendiri" }, 400);
    }

    const [rows] = await db.execute("SELECT is_active, package FROM users WHERE username=? LIMIT 1", [username]);
    const current = (rows as Array<{ is_active: number; package: string | null }>)[0];
    if (!current) return json({ status: false, message: "User tidak ditemukan" }, 404);

    const newActive = Number(current.is_active) !== 1;
    if (newActive) {
      const pkgDays: Record<string, number> = { "1day": 1, "7days": 7, "30days": 30 };
      const pkg = current.package || "custom";
      const days = pkgDays[pkg];
      if (days) {
        await db.execute("UPDATE users SET is_active=1, expires_at=DATE_ADD(NOW(), INTERVAL ? DAY) WHERE username=?", [
          days,
          username,
        ]);
      } else {
        await db.execute("UPDATE users SET is_active=1, expires_at=NULL WHERE username=?", [username]);
      }
    } else {
      await db.execute("UPDATE users SET is_active=0 WHERE username=?", [username]);
    }

    const [updatedRows] = await db.execute("SELECT is_active, expires_at FROM users WHERE username=? LIMIT 1", [username]);
    const updated = (updatedRows as Array<{ is_active: number; expires_at: string | Date | null }>)[0];
    const active = Number(updated?.is_active || 0) === 1;
    const expiresAt = updated?.expires_at || null;
    const label = active ? `Aktif${expiresAt ? ` hingga ${dateLabel(expiresAt)}` : " tanpa batas"}` : "Nonaktif";

    return json({ status: true, is_active: active, expires_at: expiresAt, message: `Status diubah ke ${label}` });
  }

  if (action === "extend") {
    const days = Number(body.days || 0);
    if (days < 1 || days > 3650) {
      return json({ status: false, message: "Jumlah hari tidak valid (1-3650)" }, 400);
    }

    const [rows] = await db.execute("SELECT expires_at FROM users WHERE username=? LIMIT 1", [username]);
    const current = (rows as Array<{ expires_at: string | Date | null }>)[0];
    if (!current) return json({ status: false, message: "User tidak ditemukan" }, 404);

    const pkgMap: Record<number, string> = { 1: "1day", 7: "7days", 30: "30days" };
    const nextPackage = pkgMap[days] || "custom";
    const stillActive = current.expires_at && new Date(current.expires_at).getTime() > Date.now();

    await db.execute(
      stillActive
        ? "UPDATE users SET is_active=1, package=?, expires_at=DATE_ADD(expires_at, INTERVAL ? DAY) WHERE username=?"
        : "UPDATE users SET is_active=1, package=?, expires_at=DATE_ADD(NOW(), INTERVAL ? DAY) WHERE username=?",
      [nextPackage, days, username]
    );

    const [updatedRows] = await db.execute("SELECT expires_at FROM users WHERE username=? LIMIT 1", [username]);
    const expiresAt = (updatedRows as Array<{ expires_at: string | Date | null }>)[0]?.expires_at || "";

    return json({
      status: true,
      expires_at: expiresAt,
      message: `Paket diperpanjang hingga ${dateLabel(expiresAt) || "-"}`,
    });
  }

  if (action === "delete") {
    if (username === admin.user.username) {
      return json({ status: false, message: "Tidak bisa menghapus akun sendiri" }, 400);
    }

    await db.execute("DELETE FROM cookies WHERE panel_username = ?", [username]);
    await db.execute("DELETE FROM settings WHERE panel_username = ?", [username]);
    await db.execute("DELETE FROM users WHERE username = ?", [username]);

    return json({ status: true, message: `User ${username} dihapus` });
  }

  return json({ status: false, message: "Action tidak valid" }, 400);
}
