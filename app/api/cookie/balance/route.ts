import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { robloxRequest } from "@/lib/roblox";

export const dynamic = "force-dynamic";
export const revalidate = 0;

type CookieRow = {
  cookie: string;
  roblox_username: string | null;
  balance: number | null;
};

type RobloxAuth = {
  id?: number;
  name?: string;
  errors?: Array<{ message?: string }>;
};

type RobloxBalance = {
  robux?: number;
  errors?: Array<{ message?: string }>;
};

export async function GET() {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json(
      { status: false, message: "Belum login" },
      { status: 401 }
    );
  }

  const [rows] = await db.execute(
    "SELECT cookie, roblox_username, balance FROM cookies WHERE panel_username=? LIMIT 1",
    [session.username]
  );
  const cookieRow = (rows as CookieRow[])[0];

  if (!cookieRow) {
    return NextResponse.json({
      status: false,
      username: "NO COOKIE",
      balance: 0,
      active: false,
    });
  }

  const auth = await robloxRequest<RobloxAuth>(
    "https://users.roblox.com/v1/users/authenticated",
    cookieRow.cookie
  );

  if (auth.error || !auth.data || auth.data.errors?.length || !auth.data.id) {
    await db.execute("DELETE FROM cookies WHERE panel_username=?", [session.username]);
    return NextResponse.json({
      status: false,
      username: null,
      balance: null,
      active: false,
      message: auth.data?.errors?.[0]?.message || auth.error || "Cookie tidak valid",
    });
  }

  const balanceRes = await robloxRequest<RobloxBalance>(
    `https://economy.roblox.com/v1/users/${auth.data.id}/currency`,
    cookieRow.cookie
  );

  if (
    balanceRes.error ||
    balanceRes.status !== 200 ||
    !balanceRes.data ||
    balanceRes.data.errors?.length ||
    typeof balanceRes.data.robux !== "number"
  ) {
    await db.execute("DELETE FROM cookies WHERE panel_username=?", [session.username]);
    return NextResponse.json({
      status: false,
      username: null,
      balance: null,
      active: false,
      message: balanceRes.data?.errors?.[0]?.message || balanceRes.error || "Gagal mengambil balance Roblox",
    });
  }

  const balance = Number(balanceRes.data?.robux || 0);

  await db.execute("UPDATE cookies SET balance=?, is_active=1 WHERE panel_username=?", [
    balance,
    session.username,
  ]);

  return NextResponse.json({
    status: true,
    username: auth.data.name,
    balance,
    active: true,
  });
}
