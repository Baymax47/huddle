import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { clean, fail, readJson } from "@/lib/http";
import { lockHuddle } from "@/lib/lockplan";

/**
 * POST /api/huddle/:id/approve  { memberId, approve }
 * Each person approves the ready plan. When everyone has, it locks itself; the host can still lock any time.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const input = await readJson(req);
  const memberId = clean(input.memberId, 32);
  const approve = input.approve !== false;
  const sql = db();

  const rows = await sql`select h.stage, m.name, (select count(*)::int from members where huddle_id = h.id) as total
                         from huddles h join members m on m.huddle_id = h.id and m.id = ${memberId} where h.id = ${id}`;
  if (rows.length === 0) return fail("You're not in this huddle.", 403);
  if (rows[0].stage !== "planning") return fail("The plan is already locked.", 409);
  const { name, total } = rows[0] as { name: string; total: number };

  const [h] = approve
    ? await sql`update huddles set approved = array(select distinct unnest(approved || ${[memberId]}::text[]))
                where id = ${id} and not (${memberId} = any(approved)) returning approved`
    : await sql`update huddles set approved = array_remove(approved, ${memberId}) where id = ${id} returning approved`;
  if (!h) return NextResponse.json({ ok: true, locked: false }); // already in that state

  await sql`insert into messages (huddle_id, member_id, body, kind)
            values (${id}, ${memberId}, ${approve ? `${name} approved the plan` : `${name} took back their approval`}, 'system')`;

  const count = (h.approved as string[]).length;
  if (approve && count >= total) {
    await lockHuddle(id, memberId, "Everyone approved. Plan locked.");
    return NextResponse.json({ ok: true, locked: true });
  }
  return NextResponse.json({ ok: true, locked: false, count, total });
}
