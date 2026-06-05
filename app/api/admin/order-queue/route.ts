import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function json(data: Record<string, unknown>, status = 200) {
  return NextResponse.json(data, { status });
}

async function requireAdmin() {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: json({ status: false, message: "Belum login" }, 401) };
  if (user.role !== "admin") return { ok: false, error: json({ status: false, message: "Akses ditolak" }, 403) };
  return { ok: true, error: null };
}

export async function GET(request: NextRequest) {
  const admin = await requireAdmin();
  if (admin.error) return admin.error;

  const status = request.nextUrl.searchParams.get("status") || "all";
  const search = (request.nextUrl.searchParams.get("search") || "").trim();

  const where: string[] = [];
  const params: Array<string> = [];

  if (status === "pending" || status === "success") {
    where.push("status = ?");
    params.push(status);
  }

  if (search) {
    where.push(
      "(panel_username LIKE ? OR seller LIKE ? OR gamepass_name LIKE ? OR gamepass_link LIKE ? OR note LIKE ? OR message LIKE ?)"
    );
    const keyword = `%${search}%`;
    params.push(keyword, keyword, keyword, keyword, keyword, keyword);
  }

  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

  const [orders] = await db.execute(
    `SELECT id, panel_username, gamepass_id, gamepass_link, gamepass_name, seller, price,
            note, status, message, created_at, done_at
     FROM order_queue
     ${whereSql}
     ORDER BY created_at DESC
     LIMIT 300`,
    params
  );

  const [countRows] = await db.execute(
    `SELECT
        COUNT(*) AS total,
        SUM(status='pending') AS pending,
        SUM(status='success') AS success
     FROM order_queue`
  );
  const counts = (countRows as Array<{ total: number | null; pending: number | null; success: number | null }>)[0];

  return json({
    status: true,
    orders,
    counts: {
      total: Number(counts?.total || 0),
      pending: Number(counts?.pending || 0),
      success: Number(counts?.success || 0),
    },
  });
}
