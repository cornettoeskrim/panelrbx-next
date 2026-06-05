import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { robloxRequest } from "@/lib/roblox";

export const dynamic = "force-dynamic";
export const revalidate = 0;

type CookieRow = {
  cookie: string;
};

type ProductInfo = {
  TargetId: number;
  Name: string;
  PriceInRobux: number;
  Creator?: {
    Name?: string;
  };
  errors?: Array<{ message?: string }>;
};

type GamepassDetails = {
  placeId?: number;
  priceInformation?: {
    enabledFeatures?: unknown[];
  };
};

function slug(text: string) {
  return text.trim().replace(/[^a-z0-9]+/gi, "-").replace(/^-+|-+$/g, "") || "gamepass";
}

function gamepassId(input: string) {
  const match = input.match(/game-pass\/(\d+)/i);
  return match?.[1] || input.replace(/[^0-9]/g, "");
}

export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ status: false, message: "Session expired" }, { status: 401 });

  const id = gamepassId(request.nextUrl.searchParams.get("id") || "");
  if (!id) return NextResponse.json({ status: false, message: "No ID provided" }, { status: 400 });

  const [accountRows] = await db.execute(
    `SELECT is_active, (expires_at IS NOT NULL AND expires_at < NOW()) AS is_expired
     FROM users WHERE username=? LIMIT 1`,
    [user.username]
  );
  const account = (accountRows as Array<{ is_active: number; is_expired: number }>)[0];
  if (!account || Number(account.is_active) !== 1 || Number(account.is_expired) === 1) {
    return NextResponse.json({ status: false, message: "Akun belum aktif. Silakan beli paket terlebih dahulu." }, { status: 403 });
  }

  const [cookieRows] = await db.execute("SELECT cookie FROM cookies WHERE panel_username=? LIMIT 1", [user.username]);
  const cookie = (cookieRows as CookieRow[])[0]?.cookie;
  if (!cookie) return NextResponse.json({ status: false, message: "Input Cookie Dulu" }, { status: 400 });

  const info = await robloxRequest<ProductInfo>(`https://apis.roblox.com/game-passes/v1/game-passes/${id}/product-info`);
  if (info.error || !info.data || info.data.errors?.length || !info.data.TargetId) {
    return NextResponse.json({ status: false, message: "Invalid Gamepass ID" }, { status: 404 });
  }

  const detail = await robloxRequest<GamepassDetails>(
    `https://apis.roblox.com/game-passes/v1/game-passes/${id}/details`,
    cookie
  );
  const regionalPrice = Boolean(detail.data?.priceInformation?.enabledFeatures?.[0]);

  return NextResponse.json({
    status: true,
    url: `https://www.roblox.com/game-pass/${info.data.TargetId}/${slug(info.data.Name)}`,
    price: Number(info.data.PriceInRobux || 0),
    seller: info.data.Creator?.Name || "-",
    placeId: detail.data?.placeId || null,
    region: regionalPrice,
  });
}
