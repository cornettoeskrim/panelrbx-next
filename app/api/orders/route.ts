import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const revalidate = 0;

type CountRow = {
  total: number;
};

export async function GET(req: NextRequest) {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json(
      { status: false, message: "Belum login" },
      { status: 401 }
    );
  }

  const params = req.nextUrl.searchParams;
  const page = Math.max(1, Number(params.get("page") || 1));
  const limit = Math.min(50, Math.max(5, Number(params.get("limit") || 15)));
  const offset = (page - 1) * limit;
  const status = params.get("status") || "all";
  const search = (params.get("search") || "").trim();
  const all = params.get("all") === "1" && session.role === "admin";

  const where: string[] = [];
  const values: Array<string | number> = [];
  if (!all) {
    where.push("panel_username = ?");
    values.push(session.username);
  }

  if (status === "0" || status === "1") {
    where.push("status = ?");
    values.push(Number(status));
  }

  if (search) {
    where.push(
      "(panel_username LIKE ? OR seller LIKE ? OR roblox_username LIKE ? OR message LIKE ? OR gamepass_link LIKE ?)"
    );
    const like = `%${search}%`;
    values.push(like, like, like, like, like);
  }

  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

  const [countRows] = await db.execute(
    `SELECT COUNT(*) AS total FROM orders ${whereSql}`,
    values
  );
  const total = Number((countRows as CountRow[])[0]?.total || 0);

  const [orders] = await db.execute(
    `SELECT id, panel_username, roblox_username, gamepass_link, seller, price, status, message,
            DATE_FORMAT(created_at, '%d %b %Y %H:%i') AS created_at
     FROM orders
     ${whereSql}
     ORDER BY created_at DESC
     LIMIT ? OFFSET ?`,
    [...values, limit, offset]
  );

  return NextResponse.json({
    status: true,
    total,
    page,
    limit,
    orders,
  });
}
