import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function json(data: Record<string, unknown>, status = 200) {
  return NextResponse.json(data, { status });
}

const plans: Record<string, { label: string; days: number; amount: number }> = {
  "1day": { label: "1 Hari", days: 1, amount: 5000 },
  "7days": { label: "7 Hari", days: 7, amount: 25000 },
  "30days": { label: "1 Bulan", days: 30, amount: 75000 },
};

async function ensurePackageOrdersTable() {
  await db.execute(`
    CREATE TABLE IF NOT EXISTS package_orders (
      id INT AUTO_INCREMENT PRIMARY KEY,
      order_id VARCHAR(64) NOT NULL UNIQUE,
      panel_username VARCHAR(50) NOT NULL,
      package VARCHAR(20) NOT NULL,
      package_label VARCHAR(50) NOT NULL,
      days INT NOT NULL DEFAULT 0,
      amount INT NOT NULL DEFAULT 0,
      status ENUM('PENDING','PAID','EXPIRED','DENIED','CANCEL','FAILED') DEFAULT 'PENDING',
      midtrans_transaction_id VARCHAR(100) DEFAULT NULL,
      payment_type VARCHAR(50) DEFAULT NULL,
      snap_token VARCHAR(255) DEFAULT NULL,
      redirect_url TEXT DEFAULT NULL,
      raw_response MEDIUMTEXT DEFAULT NULL,
      paid_at DATETIME DEFAULT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )
  `);
}

export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) return json({ status: false, message: "Belum login" }, 401);

  await ensurePackageOrdersTable();

  const scopeAll = request.nextUrl.searchParams.get("scope") === "all" && user.role === "admin";
  const limit = Math.min(300, Math.max(1, Number(request.nextUrl.searchParams.get("limit") || (scopeAll ? 200 : 50))));
  const status = (request.nextUrl.searchParams.get("status") || "").trim().toUpperCase();
  const search = (request.nextUrl.searchParams.get("search") || "").trim();

  const where: string[] = [];
  const values: Array<string | number> = [];

  if (!scopeAll) {
    where.push("panel_username = ?");
    values.push(user.username);
  }

  if (["PENDING", "PAID", "EXPIRED", "DENIED", "CANCEL", "FAILED"].includes(status)) {
    where.push("status = ?");
    values.push(status);
  }

  if (search) {
    where.push("(order_id LIKE ? OR panel_username LIKE ? OR package_label LIKE ? OR payment_type LIKE ?)");
    const keyword = `%${search}%`;
    values.push(keyword, keyword, keyword, keyword);
  }

  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const [orders] = await db.execute(
    `SELECT order_id, panel_username, package, package_label, days, amount, status, payment_type,
            redirect_url, midtrans_transaction_id, paid_at,
            DATE_FORMAT(created_at, '%d %b %Y %H:%i') AS created_at
     FROM package_orders
     ${whereSql}
     ORDER BY created_at DESC
     LIMIT ?`,
    [...values, limit]
  );

  const [countRows] = await db.execute(
    `SELECT
        COUNT(*) AS total,
        SUM(status='PENDING') AS pending,
        SUM(status='PAID') AS paid,
        SUM(status NOT IN ('PENDING','PAID')) AS failed
     FROM package_orders
     ${scopeAll ? "" : "WHERE panel_username = ?"}`,
    scopeAll ? [] : [user.username]
  );
  const counts = (countRows as Array<{ total: number | null; pending: number | null; paid: number | null; failed: number | null }>)[0];

  return json({
    status: true,
    orders,
    scope: scopeAll ? "all" : "mine",
    counts: {
      total: Number(counts?.total || 0),
      pending: Number(counts?.pending || 0),
      paid: Number(counts?.paid || 0),
      failed: Number(counts?.failed || 0),
    },
  });
}

export async function POST(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) return json({ status: false, message: "Unauthorized" }, 401);

  await ensurePackageOrdersTable();

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const action = String(body.action || "");
  if (action !== "create") return json({ status: false, message: "Action tidak valid" }, 400);

  const packageName = String(body.package || "").trim();
  const plan = plans[packageName];
  if (!plan) return json({ status: false, message: "Paket tidak valid" }, 400);

  const serverKey = process.env.MIDTRANS_SERVER_KEY || "";
  if (!serverKey) return json({ status: false, message: "Server key Midtrans belum diset" }, 400);

  const orderId = `PKG-${new Date().toISOString().replace(/[-:TZ.]/g, "").slice(0, 14)}-${randomBytes(3).toString("hex").toUpperCase()}`;
  const baseUrl = request.nextUrl.origin;
  const isProduction = process.env.MIDTRANS_IS_PRODUCTION === "true";
  const snapUrl = isProduction
    ? "https://app.midtrans.com/snap/v1/transactions"
    : "https://app.sandbox.midtrans.com/snap/v1/transactions";

  const payload = {
    transaction_details: {
      order_id: orderId,
      gross_amount: plan.amount,
    },
    item_details: [
      {
        id: packageName,
        price: plan.amount,
        quantity: 1,
        name: `Perpanjang Paket ${plan.label}`,
      },
    ],
    customer_details: {
      first_name: user.username,
    },
    callbacks: {
      finish: `${baseUrl}/dashboard`,
      unfinish: `${baseUrl}/dashboard`,
      error: `${baseUrl}/dashboard`,
    },
    notification_url: `${baseUrl}/api/midtrans/notification`,
    custom_field1: user.username,
    custom_field2: packageName,
  };

  try {
    const res = await fetch(snapUrl, {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${serverKey}:`).toString("base64")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      cache: "no-store",
    });
    const snap = (await res.json().catch(() => null)) as { token?: string; redirect_url?: string; error_messages?: string[] } | null;

    if (!res.ok || !snap?.token || !snap.redirect_url) {
      return json({
        status: false,
        message: snap?.error_messages?.join(", ") || "Gagal membuat transaksi Midtrans",
      }, 502);
    }

    await db.execute(
      `INSERT INTO package_orders
          (order_id, panel_username, package, package_label, days, amount, status, snap_token, redirect_url, raw_response)
       VALUES
          (?, ?, ?, ?, ?, ?, 'PENDING', ?, ?, ?)`,
      [
        orderId,
        user.username,
        packageName,
        plan.label,
        plan.days,
        plan.amount,
        snap.token,
        snap.redirect_url,
        JSON.stringify(snap),
      ]
    );

    return json({
      status: true,
      message: "Transaksi berhasil dibuat",
      order_id: orderId,
      snap_token: snap.token,
      redirect_url: snap.redirect_url,
    });
  } catch (error) {
    return json({
      status: false,
      message: `Gagal membuat transaksi: ${error instanceof Error ? error.message : String(error)}`,
    }, 500);
  }
}
