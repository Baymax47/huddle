import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { clean, fail, readJson } from "@/lib/http";
import { lockHuddle, reopenHuddle } from "@/lib/lockplan";

// POST /api/huddle/:id/lock  { memberId, unlock? }   The host can lock any time (or reopen, same as everyone else).
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const input = await readJson(req);
  const memberId = clean(input.memberId, 32);
  const sql = db();
  const rows = await sql`select h.host_id, h.stage, m.name from huddles h left join members m on m.id = ${memberId} and m.huddle_id = h.id
                         where h.id = ${id}`;
  if (rows.length === 0) return fail("This huddle doesn't exist.", 404);
  if (rows[0].host_id !== memberId) return fail("Only the host can lock the plan.", 403);

  if (input.unlock === true) {
    await reopenHuddle(id, { id: memberId, name: rows[0].name as string }, clean(input.reason, 140) || "Reopening the plan to change something.");
  } else {
    if (rows[0].stage !== "planning") return fail("The plan is already locked.", 409);
    await lockHuddle(id, memberId, `${rows[0].name} locked the plan.`);
  }
  return NextResponse.json({ ok: true });
}
