import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { setSessionUser } from "@/lib/auth";

type UserRow = {
  username: string;
  password: string;
  role: string;
  is_active: number;
  is_expired: number;
};

function clientIp(req: NextRequest) {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "unknown"
  );
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const username = String(body?.username ?? "").trim();
    const password = String(body?.password ?? "");

    if (!username || !password) {
      return NextResponse.json(
        { status: false, message: "Username dan password wajib diisi" },
        { status: 400 }
      );
    }

    const [rows] = await db.execute(
      `SELECT username, password, role, is_active,
              (expires_at IS NOT NULL AND expires_at < NOW()) AS is_expired
       FROM users
       WHERE username = ?
       LIMIT 1`,
      [username]
    );
    const users = rows as UserRow[];
    const user = users[0];

    if (!user) {
      return NextResponse.json(
        { status: false, message: "Username tidak ditemukan" },
        { status: 404 }
      );
    }

    const passwordOk = await bcrypt.compare(password, user.password);
    if (!passwordOk) {
      return NextResponse.json(
        { status: false, message: "Username atau password salah" },
        { status: 401 }
      );
    }

    if (Number(user.is_expired) === 1) {
      await db.execute("UPDATE users SET is_active=0 WHERE username=?", [user.username]);
      user.is_active = 0;
    }

    await db.execute("UPDATE users SET last_login=NOW(), last_ip=? WHERE username=?", [
      clientIp(req),
      user.username,
    ]);
    await setSessionUser({ username: user.username, role: user.role });

    return NextResponse.json({
      status: true,
      message: "Login berhasil",
      user: {
        username: user.username,
        role: user.role,
        is_active: Number(user.is_active) === 1,
        is_expired: Number(user.is_expired) === 1,
      },
    });
  } catch (error) {
    return NextResponse.json(
      {
        status: false,
        message: "Gagal login",
        error: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    );
  }
}
