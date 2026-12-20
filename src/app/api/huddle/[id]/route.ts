import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { fail } from "@/lib/http";

export const dynamic = "force-dynamic";

// GET /api/huddle/:id?after=<lastMessageId>   Polled every 2s.
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const after = Math.max(0, Number(new URL(req.url).searchParams.get("after")) || 0);
  const sql = db();

  const [huddles, members, messages, tasks, expenses, monid] = await Promise.all([
    sql`select id, title, kind, stage, plan, plan_ui, plan_error, host_id, tz, planned_through::int as planned_through,
               (planning_until is not null and planning_until > now()) as planning, updated_at, approved,
               version, locked_plan, reopened, changes
        from huddles where id = ${id}`,
    sql`select id, name, color, claimed from members where huddle_id = ${id} order by joined_at`,
    sql`select id::int as id, kind, member_id, body, created_at from messages
        where huddle_id = ${id} and id > ${after} order by id limit 300`,
    sql`select id, member_id, body, done from tasks where huddle_id = ${id} order by created_at, id`,
    sql`select id, paid_by, amount_minor, label, split_between, currency, source from expenses where huddle_id = ${id} order by created_at, id`,
    sql`select count(*)::int as calls, count(*) filter (where cached)::int as cached, 0::float as cost_usd
        from monid_calls where huddle_id = ${id}`,
  ]);

  if (huddles.length === 0) return fail("This huddle doesn't exist. Check the link.", 404);
  return NextResponse.json(
    { huddle: huddles[0], members, messages, tasks, expenses, monid: monid[0] },
    { headers: { "Cache-Control": "no-store" } },
  );
}
