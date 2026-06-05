import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { cookieLooksValid, refreshRobloxCookie, robloxRequest } from "@/lib/roblox";

type RobloxAuth = {
  id?: number;
  name?: string;
  displayName?: string;
  errors?: Array<{ message?: string }>;
};

type RobloxBalance = {
  robux?: number;
};

type RobloxThumb = {
  data?: Array<{ imageUrl?: string }>;
};

export async function POST(req: NextRequest) {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json(
      { status: false, message: "Belum login" },
      { status: 401 }
    );
  }

  const body = await req.json().catch(() => null);
  const cookie = String(body?.cookie ?? "").trim();

  if (!cookie) {
    return NextResponse.json(
      { status: false, message: "Cookie kosong" },
      { status: 400 }
    );
  }

  if (!cookieLooksValid(cookie)) {
    return NextResponse.json(
      { status: false, message: "Format cookie tidak valid" },
      { status: 400 }
    );
  }

  const refreshedCookie = await refreshRobloxCookie(cookie);
  const finalCookie = refreshedCookie || cookie;

  const auth = await robloxRequest<RobloxAuth>(
    "https://users.roblox.com/v1/users/authenticated",
    finalCookie
  );

  if (auth.error || !auth.data || auth.data.errors?.length || !auth.data.id) {
    return NextResponse.json(
      {
        status: false,
        message: auth.data?.errors?.[0]?.message || auth.error || "Cookie tidak valid",
      },
      { status: 400 }
    );
  }

  const userId = Number(auth.data.id);
  const username = auth.data.name || "-";
  const displayName = auth.data.displayName || username;

  const [balanceRes, thumbRes, premiumRes] = await Promise.all([
    robloxRequest<RobloxBalance>(
      `https://economy.roblox.com/v1/users/${userId}/currency`,
      finalCookie
    ),
    robloxRequest<RobloxThumb>(
      `https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=${userId}&size=150x150&format=Png&isCircular=false`
    ),
    robloxRequest<boolean>(
      `https://premiumfeatures.roblox.com/v1/users/${userId}/validate-membership`,
      finalCookie
    ),
  ]);

  const balance = Number(balanceRes.data?.robux || 0);
  const avatar = thumbRes.data?.data?.[0]?.imageUrl || "";
  const isPremium = premiumRes.data === true;

  await db.execute(
    `INSERT INTO cookies
        (panel_username, roblox_username, roblox_user_id, display_name, cookie, balance, avatar, is_premium, is_active, session_id)
     VALUES
        (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
     ON DUPLICATE KEY UPDATE
        roblox_username = VALUES(roblox_username),
        roblox_user_id = VALUES(roblox_user_id),
        display_name = VALUES(display_name),
        cookie = VALUES(cookie),
        balance = VALUES(balance),
        avatar = VALUES(avatar),
        is_premium = VALUES(is_premium),
        is_active = 1,
        session_id = VALUES(session_id),
        updated_at = NOW()`,
    [
      session.username,
      username,
      userId,
      displayName,
      finalCookie,
      balance,
      avatar,
      isPremium ? 1 : 0,
      "next",
    ]
  );

  return NextResponse.json({
    status: true,
    displayName,
    username,
    isPremium,
    userId,
    balance,
    avatar,
    refreshed: Boolean(refreshedCookie),
  });
}
