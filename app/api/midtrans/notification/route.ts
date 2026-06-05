import { NextRequest, NextResponse } from "next/server";
import { createHash } from "crypto";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";
export const revalidate = 0;

type MidtransNotification = {
  order_id?: string;
  status_code?: string;
  gross_amount?: string;
  signature_key?: string;
  transaction_status?: string;
  fraud_status?: string;
  transaction_id?: string;
  payment_type?: string;
};

async function markPackageOrderPaid(
  orderId: string,
  transactionId: string | null,
  paymentType: string | null,
  raw: string
) {
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();

    const [rows] = await connection.execute("SELECT * FROM package_orders WHERE order_id=? FOR UPDATE", [orderId]);
    const order = (rows as Array<{ status: string; panel_username: string; package: string; days: number }>)[0];
    if (!order) {
      await connection.rollback();
      return false;
    }

    if (order.status !== "PAID") {
      const [userRows] = await connection.execute("SELECT expires_at FROM users WHERE username=? LIMIT 1", [order.panel_username]);
      const user = (userRows as Array<{ expires_at: string | null }>)[0];
      const hasActiveExpiry = user?.expires_at && new Date(user.expires_at).getTime() > Date.now();

      await connection.execute(
        hasActiveExpiry
          ? "UPDATE users SET is_active=1, package=?, expires_at=DATE_ADD(expires_at, INTERVAL ? DAY) WHERE username=?"
          : "UPDATE users SET is_active=1, package=?, expires_at=DATE_ADD(NOW(), INTERVAL ? DAY) WHERE username=?",
        [order.package, Number(order.days), order.panel_username]
      );
    }

    await connection.execute(
      `UPDATE package_orders
       SET status='PAID',
           midtrans_transaction_id=COALESCE(?, midtrans_transaction_id),
           payment_type=COALESCE(?, payment_type),
           raw_response=?,
           paid_at=COALESCE(paid_at, NOW())
       WHERE order_id=?`,
      [transactionId, paymentType, raw, orderId]
    );

    await connection.commit();
    return true;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as MidtransNotification;
  const serverKey = process.env.MIDTRANS_SERVER_KEY || "";
  if (!serverKey) return NextResponse.json({ status: false, message: "Server key belum diset" }, { status: 400 });

  const orderId = String(body.order_id || "");
  if (!orderId) return NextResponse.json({ status: false, message: "order_id kosong" }, { status: 400 });

  const expectedSignature = createHash("sha512")
    .update(`${body.order_id || ""}${body.status_code || ""}${body.gross_amount || ""}${serverKey}`)
    .digest("hex");

  if (body.signature_key && body.signature_key !== expectedSignature) {
    return NextResponse.json({ status: false, message: "Signature invalid" }, { status: 403 });
  }

  const txStatus = String(body.transaction_status || "");
  const fraudStatus = String(body.fraud_status || "");
  const paid = txStatus === "settlement" || (txStatus === "capture" && (!fraudStatus || fraudStatus === "accept"));
  const raw = JSON.stringify(body);

  if (paid) {
    await markPackageOrderPaid(orderId, body.transaction_id || null, body.payment_type || null, raw);
    return NextResponse.json({ status: true, message: "PAID" });
  }

  const map: Record<string, string> = {
    pending: "PENDING",
    deny: "DENIED",
    expire: "EXPIRED",
    cancel: "CANCEL",
    failure: "FAILED",
  };
  const nextStatus = map[txStatus];
  if (nextStatus && nextStatus !== "PENDING") {
    await db.execute(
      `UPDATE package_orders
       SET status=?, midtrans_transaction_id=COALESCE(?, midtrans_transaction_id),
           payment_type=COALESCE(?, payment_type), raw_response=?
       WHERE order_id=?`,
      [nextStatus, body.transaction_id || null, body.payment_type || null, raw, orderId]
    );
  }

  return NextResponse.json({ status: true, message: nextStatus || "PENDING" });
}
