import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { clean, fail, readJson } from "@/lib/http";
import { claim, runPlanner } from "@/lib/planner";

export const maxDuration = 120;

// POST /api/huddle/:id/plan  { memberId, force? }
// Any member's browser asks for a replan after the chat goes quiet; the claim makes sure only one runs.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const input = await readJson(req);
  const memberId = clean(input.memberId, 32);
  const member = await db()`select 1 from members where id = ${memberId} and huddle_id = ${id}`;
  if (member.length === 0) return fail("You're not in this huddle.", 403);

  const { ok, through } = await claim(id, input.force === true);
  if (!ok) return NextResponse.json({ started: false });

  try {
    await runPlanner(id, through);
    return NextResponse.json({ started: true, done: true });
  } catch (err) {
    return fail(err instanceof Error ? err.message : "Couldn't update the plan.", 502);
  }
}
