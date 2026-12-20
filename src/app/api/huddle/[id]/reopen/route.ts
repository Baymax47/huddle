import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { clean, fail, readJson } from "@/lib/http";
import { reopenHuddle } from "@/lib/lockplan";

// POST /api/huddle/:id/reopen  { memberId, reason }   Anyone in the huddle can reopen a locked plan, with a reason.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const input = await readJson(req);
  const memberId = clean(input.memberId, 32);
  const reason = clean(input.reason, 140);
  if (reason.length < 3) return fail("Say what changed, in a few words.");

  const sql = db();
  const rows = await sql`select m.name, h.stage from members m join huddles h on h.id = m.huddle_id
                         where m.id = ${memberId} and h.id = ${id}`;
  if (rows.length === 0) return fail("You're not in this huddle.", 403);
  if (rows[0].stage === "planning") return fail("The plan is already open.", 409);

  const done = await reopenHuddle(id, { id: memberId, name: rows[0].name as string }, reason);
  if (!done) return fail("The plan is already open.", 409);
  return NextResponse.json({ ok: true, ...done });
}
