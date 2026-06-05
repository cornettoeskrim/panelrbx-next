import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { robloxRequest } from "@/lib/roblox";

export const dynamic = "force-dynamic";
export const revalidate = 0;

type UsernameLookup = {
  data?: Array<{
    id: number;
    name: string;
    displayName: string;
  }>;
};

type GamesResponse = {
  data?: Array<{
    id: number;
    name: string;
    rootPlace?: {
      id?: number;
    };
  }>;
};

type PassesResponse = {
  gamePasses?: Array<{
    id: number;
    name: string;
    price: number;
    isOwned?: boolean;
  }>;
};

function slug(text: string) {
  return text.trim().replace(/[^a-z0-9]+/gi, "-").replace(/^-+|-+$/g, "") || "gamepass";
}

export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ success: false, message: "Session expired" }, { status: 401 });

  const [accountRows] = await db.execute(
    `SELECT is_active, (expires_at IS NOT NULL AND expires_at < NOW()) AS is_expired
     FROM users WHERE username=? LIMIT 1`,
    [user.username]
  );
  const account = (accountRows as Array<{ is_active: number; is_expired: number }>)[0];
  if (!account || Number(account.is_active) !== 1 || Number(account.is_expired) === 1) {
    return NextResponse.json({ success: false, message: "Akun belum aktif. Silakan beli paket terlebih dahulu." }, { status: 403 });
  }

  const usernameInput = (request.nextUrl.searchParams.get("username") || "").trim();
  if (!usernameInput) return NextResponse.json({ success: false, message: "parameter username wajib diisi" }, { status: 400 });

  const userRes = await robloxRequest<UsernameLookup>("https://users.roblox.com/v1/usernames/users", undefined, {
    method: "POST",
    body: JSON.stringify({ usernames: [usernameInput], excludeBannedUsers: true }),
    headers: { "Content-Type": "application/json" },
  });
  if (userRes.error || userRes.status !== 200) {
    return NextResponse.json({ success: false, message: "gagal mengambil data user", error: userRes.error }, { status: 502 });
  }

  const robloxUser = userRes.data?.data?.[0];
  if (!robloxUser?.id) {
    return NextResponse.json({ success: false, message: "user tidak ditemukan" }, { status: 404 });
  }

  const gamesRes = await robloxRequest<GamesResponse>(
    `https://games.roblox.com/v2/users/${robloxUser.id}/games?sortOrder=Asc&limit=50`
  );
  if (gamesRes.error || gamesRes.status !== 200) {
    return NextResponse.json({ success: false, message: "gagal mengambil daftar game user" }, { status: 502 });
  }

  const games = [];
  for (const game of gamesRes.data?.data || []) {
    const universeId = game.id;
    if (!universeId) continue;

    const passRes = await robloxRequest<PassesResponse>(
      `https://apis.roblox.com/game-passes/v1/universes/${universeId}/game-passes?passView=Full`
    );
    const gamePasses = [];
    if (!passRes.error && passRes.status === 200) {
      for (const pass of passRes.data?.gamePasses || []) {
        if (pass.isOwned === false) {
          gamePasses.push({
            id: pass.id || null,
            name: pass.name || null,
            price: Number(pass.price || 0),
            link: `https://www.roblox.com/game-pass/${pass.id || ""}/${slug(pass.name || "Gamepass")}`,
          });
        }
      }
    }

    games.push({
      placeId: game.rootPlace?.id || null,
      universeId,
      universeName: game.name || null,
      gamePasses,
    });
  }

  return NextResponse.json({
    success: true,
    user: {
      id: robloxUser.id,
      username: robloxUser.name,
      displayName: robloxUser.displayName,
    },
    totalGames: games.length,
    games,
  });
}
