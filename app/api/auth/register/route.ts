import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { setSessionUser } from "@/lib/auth";

function clientIp(req: NextRequest) {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "unknown"
  );
}

function validUsername(username: string) {
  return /^[a-zA-Z0-9_]{3,30}$/.test(username);
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const username = String(body?.username ?? "").trim();
    const password = String(body?.password ?? "");
    const confirmPassword = String(body?.confirmPassword ?? "");

    if (!username || !password || !confirmPassword) {
      return NextResponse.json(
        { status: false, message: "Username dan password wajib diisi" },
        { status: 400 }
      );
    }

    if (!validUsername(username)) {
      return NextResponse.json(
        { status: false, message: "Username 3-30 karakter, hanya huruf, angka, underscore" },
        { status: 400 }
      );
    }

    if (password.length < 6) {
      return NextResponse.json(
        { status: false, message: "Password minimal 6 karakter" },
        { status: 400 }
      );
    }

    if (password !== confirmPassword) {
      return NextResponse.json(
        { status: false, message: "Konfirmasi password tidak sama" },
        { status: 400 }
      );
    }

    const [existingRows] = await db.execute("SELECT id FROM users WHERE username=? LIMIT 1", [username]);
    if ((existingRows as Array<{ id: number }>).length > 0) {
      return NextResponse.json(
        { status: false, message: "Username sudah dipakai" },
        { status: 409 }
      );
    }

    const hash = await bcrypt.hash(password, 10);
    await db.execute(
      `INSERT INTO users (username, password, role, is_active, package, expires_at, last_ip)
       VALUES (?, ?, 'user', 0, NULL, NULL, ?)`,
      [username, hash, clientIp(req)]
    );

    await setSessionUser({ username, role: "user" });

    return NextResponse.json({
      status: true,
      message: "Register berhasil",
      user: {
        username,
        role: "user",
        is_active: false,
        is_expired: false,
      },
    });
  } catch (error) {
    return NextResponse.json(
      {
        status: false,
        message: "Gagal register",
        error: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    );
  }
}
