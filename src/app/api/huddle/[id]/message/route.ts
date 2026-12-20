import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { clean, fail, readJson } from "@/lib/http";

// POST /api/huddle/:id/message  { memberId, body }  ->  { message }
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const input = await readJson(req);
  const memberId = clean(input.memberId, 32);
  const body = clean(input.body, 500);
  if (!body) return fail("Write a message first.");

  const sql = db();
  const rows = await sql`select h.stage from members m join huddles h on h.id = m.huddle_id
                         where m.id = ${memberId} and h.id = ${id}`;
  if (rows.length === 0) return fail("You're not in this huddle. Join from the invite link.", 403);
  if (rows[0].stage !== "planning") return fail("The plan is locked, so the chat is closed.", 409);

  const [message] = await sql`insert into messages (huddle_id, member_id, body) values (${id}, ${memberId}, ${body})
                              returning id::int as id, kind, member_id, body, created_at`;
  return NextResponse.json({ message }, { status: 201 });
}
