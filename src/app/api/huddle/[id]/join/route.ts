import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { clean, fail, readJson } from "@/lib/http";
import { MAX_MEMBERS, colorFor, shortId } from "@/lib/ids";

// POST /api/huddle/:id/join  { name }  ->  { memberId }
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const name = clean((await readJson(req)).name, 32);
  if (!name) return fail("Add your name to join.");

  const sql = db();
  const rows = await sql`select stage, (select count(*)::int from members where huddle_id = ${id}) as count
                         from huddles where id = ${id}`;
  if (rows.length === 0) return fail("This huddle doesn't exist. Check the link.", 404);
  const { stage, count } = rows[0] as { stage: string; count: number };
  if (stage !== "planning") return fail("This plan is already locked. Ask the host to send you your ticket.", 409);

  const taken = (await sql`select id, claimed from members where huddle_id = ${id} and lower(name) = lower(${name})`) as {
    id: string;
    claimed: boolean;
  }[];
  if (taken.length && !taken[0].claimed) {
    // Imported from a pasted chat: this person's messages are already here, so they take over that member.
    await sql`update members set claimed = true where id = ${taken[0].id}`;
    return NextResponse.json({ memberId: taken[0].id, claimed: true }, { status: 200 });
  }
  if (taken.length) return fail(`Someone called ${name} is already in. Add an initial.`, 409);
  if (count >= MAX_MEMBERS) return fail(`This huddle is full (${MAX_MEMBERS} people max).`, 409);

  const memberId = shortId(12);
  await sql.transaction([
    sql`insert into members (id, huddle_id, name, color) values (${memberId}, ${id}, ${name}, ${colorFor(count)})`,
    sql`insert into messages (huddle_id, member_id, body, kind) values (${id}, ${memberId}, ${`${name} joined the huddle`}, 'system')`,
  ]);
  return NextResponse.json({ memberId }, { status: 201 });
}
