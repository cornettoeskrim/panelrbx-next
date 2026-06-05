import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { processGamepass } from "@/lib/process-roblox";

export async function POST(req: NextRequest) {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json(
      { status: false, message: "Belum login" },
      { status: 401 }
    );
  }

  const body = await req.json().catch(() => null);
  const url = String(body?.url ?? "").trim();

  if (!url) {
    return NextResponse.json(
      { status: false, message: "No URL" },
      { status: 400 }
    );
  }

  console.log(`[${new Date().toISOString()}] [PROCESS_API][START] User: ${session.username} | URL: ${url}`);
  const result = await processGamepass(session.username, url);
  console.log(
    `[${new Date().toISOString()}] [PROCESS_API][DONE] User: ${session.username} | Status: ${result.status ? "SUCCESS" : "FAILED"} | Proxy: ${
      result.proxy || "none"
    } | Message: ${result.message || "-"}`
  );
  return NextResponse.json(result);
}
