import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { clean, fail, readJson } from "@/lib/http";
import { shortId } from "@/lib/ids";

/**
 * POST /api/huddle/:id/expense
 *   { memberId, paidBy, amount, label, splitBetween: string[] }   add a bill (works before and after locking)
 *   { memberId, settle: { from, to, amount } }                    record "from paid to back"
 *   { memberId, removeId }                                        remove a bill added here (not chat ones)
 * A payback is stored as an expense paid by `from` and shared only by `to`, so balances net to zero.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const input = await readJson(req);
  const memberId = clean(input.memberId, 32);

  const sql = db();
  const members = (await sql`select id from members where huddle_id = ${id}`) as { id: string }[];
  const ids = new Set(members.map((m) => m.id));
  if (!ids.has(memberId)) return fail("You're not in this huddle.", 403);

  const [{ currency } = { currency: "INR" }] = (await sql`
    select coalesce((select currency from expenses where huddle_id = ${id} limit 1), plan->>'currency', 'INR') as currency
    from huddles where id = ${id}`) as { currency: string }[];

  if (typeof input.removeId === "string") {
    await sql`delete from expenses where id = ${clean(input.removeId, 32)} and huddle_id = ${id} and source <> 'chat'`;
  } else if (input.settle && typeof input.settle === "object") {
    const s = input.settle as { from?: unknown; to?: unknown; amount?: unknown };
    const from = clean(s.from, 32);
    const to = clean(s.to, 32);
    const amount = Math.round(Number(s.amount));
    if (!ids.has(from) || !ids.has(to) || from === to) return fail("Pick two people in the huddle.");
    if (!Number.isFinite(amount) || amount <= 0) return fail("That amount doesn't look right.");
    await sql`insert into expenses (id, huddle_id, paid_by, amount_minor, label, split_between, currency, source)
              values (${shortId(12)}, ${id}, ${from}, ${amount}, 'Paid back', ${[to]}, ${currency}, 'settle')`;
  } else {
    const paidBy = clean(input.paidBy, 32);
    const label = clean(input.label, 60) || "Bill";
    const amount = Math.round(Number(input.amount) * 100);
    const split = (Array.isArray(input.splitBetween) ? input.splitBetween : [])
      .map((x: unknown) => clean(x, 32))
      .filter((x: string) => ids.has(x));
    if (!ids.has(paidBy)) return fail("Pick who paid.");
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1e10) return fail("Enter the amount that was paid.");
    if (split.length === 0) return fail("Pick at least one person to split it with.");
    await sql`insert into expenses (id, huddle_id, paid_by, amount_minor, label, split_between, currency, source)
              values (${shortId(12)}, ${id}, ${paidBy}, ${amount}, ${label}, ${split}, ${currency}, 'manual')`;
  }

  // Bump updated_at so every ticket image re-renders with the new money line.
  await sql`update huddles set updated_at = now() where id = ${id}`;
  return NextResponse.json({ ok: true });
}
