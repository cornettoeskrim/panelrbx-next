import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { processGamepass } from "@/lib/process-roblox";

export const dynamic = "force-dynamic";

const DEFAULT_LIMIT = 15;
const MAX_LIMIT = 50;
const LOCK_NAME = "panelrbx_process_order_queue";
const DELAY_BETWEEN_ORDERS_MS = 8600;

type QueueRow = {
  id: number;
  panel_username: string;
  gamepass_id: string | number | null;
  gamepass_link: string;
  seller: string | null;
  price: number | null;
};

type LockRow = {
  locked: number | null;
};

type AccountRow = {
  is_active: number;
  is_expired: number;
};

function json(data: Record<string, unknown>, status = 200) {
  return NextResponse.json(data, { status });
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function cronAuthorized(request: NextRequest) {
  const secret = process.env.CRON_SECRET || "";
  if (!secret) return false;

  const querySecret = request.nextUrl.searchParams.get("secret") || "";
  const bearer = request.headers.get("authorization") || "";
  return querySecret === secret || bearer === `Bearer ${secret}`;
}

function orderLabel(order: QueueRow) {
  return `#${order.id} | user=${order.panel_username} | gp=${order.gamepass_id || "-"} | seller=${
    order.seller || "-"
  } | price=${Number(order.price || 0)} RBX`;
}

async function hasActivePackage(username: string) {
  const [rows] = await db.execute(
    `SELECT is_active, (expires_at IS NOT NULL AND expires_at < NOW()) AS is_expired
     FROM users
     WHERE username = ?
     LIMIT 1`,
    [username]
  );
  const account = (rows as AccountRow[])[0];
  return Boolean(account && Number(account.is_active) === 1 && Number(account.is_expired) !== 1);
}

async function updateQueueMessage(orderId: number, message: string) {
  await db.execute("UPDATE order_queue SET message=? WHERE id=?", [message, orderId]);
}

async function claimOrder(orderId: number) {
  const [result] = await db.execute(
    "UPDATE order_queue SET message='Processing by cron' WHERE id=? AND status='pending'",
    [orderId]
  );
  return Number((result as { affectedRows?: number }).affectedRows || 0) > 0;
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
  let lockAcquired = false;

  try {
    const [lockRows] = await db.execute("SELECT GET_LOCK(?, 0) AS locked", [LOCK_NAME]);
    lockAcquired = Number((lockRows as LockRow[])[0]?.locked || 0) === 1;
    if (!lockAcquired) {
      return json({ status: true, skipped: true, message: "Run sebelumnya masih berjalan" });
    }

    const [rows] = await db.execute(
      `SELECT id, panel_username, gamepass_id, gamepass_link, seller, price
       FROM order_queue
       WHERE status = 'pending'
       ORDER BY created_at ASC, id ASC
       LIMIT ?`,
      [limit]
    );
    const orders = rows as QueueRow[];
    const results: Array<Record<string, unknown>> = [];
    console.log(`[${new Date().toISOString()}] [ORDER_QUEUE_CRON][START] Ambil ${orders.length} order | limit=${limit}`);

    for (let index = 0; index < orders.length; index++) {
      const order = orders[index];
      console.log(`[${new Date().toISOString()}] [ORDER_QUEUE_CRON][PROCESS] ${orderLabel(order)}`);
      const claimed = await claimOrder(order.id);
      if (!claimed) {
        console.log(`[${new Date().toISOString()}] [ORDER_QUEUE_CRON][SKIP] Order #${order.id} sudah diproses proses lain`);
        results.push({
          id: order.id,
          status: false,
          skipped: true,
          message: "Order sudah diproses proses lain",
        });
        continue;
      }

      if (!(await hasActivePackage(order.panel_username))) {
        const message = "Akun belum aktif atau paket expired";
        await updateQueueMessage(order.id, message);
        console.log(`[${new Date().toISOString()}] [ORDER_QUEUE_CRON][FAIL] ${orderLabel(order)} | ${message}`);
        results.push({ id: order.id, status: false, order: orderLabel(order), message });
        continue;
      }

      const result = await processGamepass(order.panel_username, order.gamepass_link);
      const message = result.message || (result.status ? "Purchased" : "Failed");
      await db.execute(
        result.status
          ? "UPDATE order_queue SET status='success', done_at=NOW(), message=? WHERE id=?"
          : "UPDATE order_queue SET message=? WHERE id=?",
        [message, order.id]
      );

      results.push({
        id: order.id,
        status: Boolean(result.status),
        duplicate: Boolean(result.duplicate),
        order: orderLabel(order),
        sender: result.sender || "-",
        proxy: result.proxy || "none",
        paid: result.price || order.price || 0,
        message,
      });
      console.log(
        `[${new Date().toISOString()}] [ORDER_QUEUE_CRON][${result.status ? "OK" : "FAIL"}] ${orderLabel(order)} | Proxy: ${
          result.proxy || "none"
        } | Message: ${message}`
      );

      if (index < orders.length - 1) {
        console.log(`[${new Date().toISOString()}] [ORDER_QUEUE_CRON][DELAY] Tunggu ${DELAY_BETWEEN_ORDERS_MS}ms`);
        await sleep(DELAY_BETWEEN_ORDERS_MS);
      }
    }

    return json({
      status: true,
      limit,
      total: orders.length,
      success: results.filter((item) => item.status === true).length,
      failed: results.filter((item) => item.status === false && !item.skipped).length,
      skipped: results.filter((item) => item.skipped === true).length,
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
