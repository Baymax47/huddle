import { NextResponse } from "next/server";

// GET /api/push/key   The public VAPID key browsers need to subscribe. It's public by design.
export function GET() {
  const key = process.env.VAPID_PUBLIC_KEY;
  return NextResponse.json({ key: key ?? null }, { headers: { "Cache-Control": "public, max-age=3600" } });
}
