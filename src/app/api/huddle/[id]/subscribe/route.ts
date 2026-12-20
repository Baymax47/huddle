import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { clean, fail, readJson } from "@/lib/http";

async function isMember(id: string, memberId: string) {
  const rows = await db()`select 1 from members where id = ${memberId} and huddle_id = ${id}`;
  return rows.length > 0;
}

// POST /api/huddle/:id/subscribe  { memberId, subscription }   Turn on alerts for this huddle on this device.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const input = await readJson(req);
  const memberId = clean(input.memberId, 32);
  const sub = input.subscription as { endpoint?: string; keys?: { p256dh?: string; auth?: string } } | undefined;
  const endpoint = String(sub?.endpoint ?? "");
  const p256dh = String(sub?.keys?.p256dh ?? "");
  const auth = String(sub?.keys?.auth ?? "");
  if (!endpoint.startsWith("https://") || endpoint.length > 1000 || !p256dh || !auth || p256dh.length > 200 || auth.length > 100)
    return fail("That alert subscription isn't valid.");
  if (!(await isMember(id, memberId))) return fail("You're not in this huddle.", 403);
  await db()`insert into push_subs (endpoint, huddle_id, member_id, p256dh, auth) values (${endpoint}, ${id}, ${memberId}, ${p256dh}, ${auth})
             on conflict (endpoint, huddle_id) do update set member_id = excluded.member_id, p256dh = excluded.p256dh, auth = excluded.auth`;
  return NextResponse.json({ ok: true });
}

// DELETE /api/huddle/:id/subscribe  { memberId, endpoint }   Turn alerts off.
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const input = await readJson(req);
  const memberId = clean(input.memberId, 32);
  const endpoint = String(input.endpoint ?? "");
  await db()`delete from push_subs where huddle_id = ${id} and member_id = ${memberId} and endpoint = ${endpoint}`;
  return NextResponse.json({ ok: true });
}
