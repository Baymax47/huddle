import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { clean, fail, readJson } from "@/lib/http";

// POST /api/huddle/:id/task  { memberId, taskId, done }
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const input = await readJson(req);
  const memberId = clean(input.memberId, 32);
  const taskId = clean(input.taskId, 32);
  const sql = db();
  const member = await sql`select 1 from members where id = ${memberId} and huddle_id = ${id}`;
  if (member.length === 0) return fail("You're not in this huddle.", 403);
  await sql`update tasks set done = ${input.done === true} where id = ${taskId} and huddle_id = ${id}`;
  return NextResponse.json({ ok: true });
}
