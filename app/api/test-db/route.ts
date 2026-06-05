import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function GET() {
  try {
    const [rows] = await db.query("SELECT NOW() AS now");

    return NextResponse.json({
      status: true,
      message: "Database connected",
      data: rows,
    });
  } catch (error) {
    return NextResponse.json(
      {
        status: false,
        message: "Database connection failed",
        error: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    );
  }
}