import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";

export async function GET() {
  const user = await getSessionUser();

  if (!user) {
    return NextResponse.json(
      { status: false, message: "Belum login", user: null },
      { status: 401 }
    );
  }

  return NextResponse.json({ status: true, user });
}
