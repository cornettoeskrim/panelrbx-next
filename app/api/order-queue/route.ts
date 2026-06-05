import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { fetchWithProxy, getStickyProxy } from "@/lib/proxy";
import { processGamepass } from "@/lib/process-roblox";

type GamepassInfo = {
  Name: string;
  PriceInRobux: number;
  TargetId: number;
  Creator: {
    Name: string;
  };
};

type UsernameLookup = {
  data?: Array<{
    id: number;
    name: string;
  }>;
};

type UserGames = {
  data?: Array<{
    id: number;
  }>;
};

type UniversePasses = {
  gamePasses?: Array<{
    id: number;
    name: string;
    price: number;
  }>;
};

function json(data: Record<string, unknown>, status = 200) {
  return NextResponse.json(data, { status });
}

function slug(text: string) {
  const clean = text.trim().replace(/[^a-z0-9]+/gi, "-").replace(/^-+|-+$/g, "");
  return clean || "gamepass";
}

function gamepassId(input: string) {
  const match = input.match(/game-pass\/(\d+)/i);
  return match?.[1] || input.replace(/[^0-9]/g, "");
}

async function requireActiveUser() {
  const user = await getSessionUser();
  if (!user) return { user: null, error: json({ status: false, message: "Session expired" }, 401) };

  const [rows] = await db.execute(
    `SELECT is_active, (expires_at IS NOT NULL AND expires_at < NOW()) AS is_expired
     FROM users
     WHERE username = ?
     LIMIT 1`,
    [user.username]
  );
  const account = (rows as Array<{ is_active: number; is_expired: number }>)[0];
  if (!account || Number(account.is_active) !== 1 || Number(account.is_expired) === 1) {
    return { user: null, error: json({ status: false, message: "Paket belum aktif atau sudah expired" }, 403) };
  }

  return { user, error: null };
}

async function fetchGamepassInfo(id: string) {
  const res = await fetch(`https://apis.roblox.com/game-passes/v1/game-passes/${id}/product-info`, {
    cache: "no-store",
  });
  const info = (await res.json().catch(() => null)) as GamepassInfo | null;
  if (!res.ok || !info || !info.TargetId) return null;
  return info;
}

async function robloxJson<T>(
  panelUsername: string,
  url: string,
  init: RequestInit = {}
): Promise<{ data: T | null; status: number; error: string }> {
  try {
    const proxy = await getStickyProxy(panelUsername);
    const headers = new Headers(init.headers);
    headers.set("User-Agent", "Mozilla/5.0");
    const res = await fetchWithProxy(url, { ...init, headers, cache: "no-store" }, proxy);
    const text = await res.text();
    return {
      data: text ? (JSON.parse(text) as T) : null,
      status: res.status,
      error: "",
    };
  } catch (error) {
    return {
      data: null,
      status: 0,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

async function insertOrder(
  panelUsername: string,
  gpId: string,
  link: string,
  name: string,
  seller: string,
  price: number,
  note: string
) {
  const [result] = await db.execute(
    `INSERT INTO order_queue (panel_username, gamepass_id, gamepass_link, gamepass_name, seller, price, note)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [panelUsername, gpId, link, name, seller, price, note]
  );
  const id = Number((result as { insertId: number }).insertId);

  return {
    id,
    gamepass_id: gpId,
    gamepass_link: link,
    gamepass_name: name,
    seller,
    price,
    note,
    status: "pending",
    message: null,
    created_at: new Date().toISOString(),
  };
}

export async function GET(request: NextRequest) {
  const { user, error } = await requireActiveUser();
  if (error) return error;

  const status = request.nextUrl.searchParams.get("status") || "all";
  const where = ["panel_username = ?"];
  const params: Array<string> = [user.username];
  if (status === "pending" || status === "success") {
    where.push("status = ?");
    params.push(status);
  }

  const [rows] = await db.execute(
    `SELECT id, gamepass_id, gamepass_link, gamepass_name, seller, price, note, status, message, created_at, done_at
     FROM order_queue
     WHERE ${where.join(" AND ")}
     ORDER BY created_at DESC`,
    params
  );

  return json({ status: true, orders: rows });
}

export async function POST(request: NextRequest) {
  const { user, error } = await requireActiveUser();
  if (error) return error;

  const action = request.nextUrl.searchParams.get("action") || "add";
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;

  if (action === "add") {
    const linkInput = String(body.link || "").trim();
    const note = String(body.note || "").trim();
    if (!linkInput) return json({ status: false, message: "Link tidak boleh kosong" }, 400);

    const id = gamepassId(linkInput);
    if (!id) return json({ status: false, message: "Link gamepass tidak valid" }, 400);

    const info = await fetchGamepassInfo(id);
    if (!info) return json({ status: false, message: "Gamepass tidak ditemukan" }, 404);

    const link = `https://www.roblox.com/game-pass/${info.TargetId}/${slug(info.Name)}`;
    const order = await insertOrder(
      user.username,
      id,
      link,
      info.Name,
      info.Creator?.Name || "-",
      Number(info.PriceInRobux || 0),
      note
    );

    return json({ status: true, order });
  }

  if (action === "add_username") {
    const username = String(body.username || "").trim();
    const price = Number(String(body.price || "").replace(/[^0-9]/g, ""));
    const note = String(body.note || "").trim();

    if (!username) return json({ status: false, message: "Username Roblox wajib diisi" }, 400);
    if (!price || price <= 0) return json({ status: false, message: "Harga gamepass wajib diisi" }, 400);

    const userRes = await robloxJson<UsernameLookup>(
      user.username,
      "https://users.roblox.com/v1/usernames/users",
      {
        method: "POST",
        body: JSON.stringify({ usernames: [username], excludeBannedUsers: true }),
        headers: { "Content-Type": "application/json" },
      }
    );
    if (userRes.error) return json({ status: false, message: `Gagal request ke Roblox: ${userRes.error}` }, 502);
    if (userRes.status !== 200) return json({ status: false, message: "Gagal mengambil data user Roblox" }, 502);

    const robloxUser = userRes.data?.data?.[0];
    if (!robloxUser?.id) return json({ status: false, message: "Username Roblox tidak ditemukan" }, 404);

    const gamesRes = await robloxJson<UserGames>(
      user.username,
      `https://games.roblox.com/v2/users/${robloxUser.id}/games?sortOrder=Asc&limit=50`
    );
    if (gamesRes.error) return json({ status: false, message: `Gagal mengambil daftar game: ${gamesRes.error}` }, 502);
    if (gamesRes.status !== 200) return json({ status: false, message: "Gagal mengambil daftar game user" }, 502);

    const matches: Array<{ id: string; name: string; price: number; link: string }> = [];
    for (const game of gamesRes.data?.data || []) {
      if (!game.id) continue;
      const passRes = await robloxJson<UniversePasses>(
        user.username,
        `https://apis.roblox.com/game-passes/v1/universes/${game.id}/game-passes?passView=Full`
      );
      if (passRes.status !== 200 || !passRes.data) continue;

      for (const pass of passRes.data.gamePasses || []) {
        if (Number(pass.price || 0) !== price || !pass.id) continue;
        const passName = pass.name || "Gamepass";
        matches.push({
          id: String(pass.id),
          name: passName,
          price,
          link: `https://www.roblox.com/game-pass/${pass.id}/${slug(passName)}`,
        });
      }
    }

    if (!matches.length) {
      return json({ status: false, message: `Gamepass ${price} RBX tidak ditemukan di username ${robloxUser.name}` }, 404);
    }

    const match = matches[0];
    const order = await insertOrder(user.username, match.id, match.link, match.name, robloxUser.name, match.price, note);

    return json({
      status: true,
      order,
      matched_count: matches.length,
      message:
        matches.length > 1
          ? "Ditemukan beberapa gamepass dengan harga sama, yang pertama dimasukkan ke queue"
          : "Order berhasil ditambahkan",
    });
  }

  if (action === "send") {
    const id = Number(body.id || 0);
    const [rows] = await db.execute(
      `SELECT id, gamepass_link
       FROM order_queue
       WHERE id = ? AND panel_username = ? AND status = 'pending'
       LIMIT 1`,
      [id, user.username]
    );
    const order = (rows as Array<{ id: number; gamepass_link: string }>)[0];
    if (!order) return json({ status: false, message: "Order tidak ditemukan atau sudah diproses" }, 404);

    const result = await processGamepass(user.username, order.gamepass_link);
    await db.execute(
      result.status
        ? "UPDATE order_queue SET status='success', done_at=NOW(), message=? WHERE id=? AND panel_username=?"
        : "UPDATE order_queue SET message=? WHERE id=? AND panel_username=?",
      [result.message || (result.status ? "Purchased" : "Failed"), id, user.username]
    );

    return json({ status: Boolean(result.status), message: result.message || "Failed" });
  }

  if (action === "done") {
    const id = Number(body.id || 0);
    await db.execute(
      "UPDATE order_queue SET status='success', message='Success', done_at=NOW() WHERE id=? AND panel_username=?",
      [id, user.username]
    );
    return json({ status: true, message: "Success" });
  }

  if (action === "delete") {
    const id = Number(body.id || 0);
    await db.execute("DELETE FROM order_queue WHERE id=? AND panel_username=?", [id, user.username]);
    return json({ status: true });
  }

  return json({ status: false, message: "Action tidak dikenal" }, 400);
}
