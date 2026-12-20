import { db } from "./db";
import { balances, money, settle } from "./split";
import type { Expense, Member, PlanFacts } from "./types";

export interface TicketData {
  huddleId: string;
  title: string;
  tz: string;
  plan: PlanFacts;
  member: Member;
  members: Member[];
  tasks: string[];
  moneyLines: string[];
  shareLine: string | null;
}

export async function loadTicket(huddleId: string, memberId: string): Promise<TicketData | null> {
  const sql = db();
  const [h] = await sql`select id, title, plan, tz from huddles where id = ${huddleId}`;
  if (!h) return null;
  const members = (await sql`select id, name, color from members where huddle_id = ${huddleId} order by joined_at`) as Member[];
  const member = members.find((m) => m.id === memberId);
  if (!member) return null;
  const tasks = (await sql`select body from tasks where huddle_id = ${huddleId} and member_id = ${memberId} order by created_at`) as {
    body: string;
  }[];
  const expenses = (await sql`select id, paid_by, amount_minor, label, split_between, currency, source from expenses
                              where huddle_id = ${huddleId}`) as Expense[];

  const currency = expenses[0]?.currency ?? (h.plan as PlanFacts).currency ?? "INR";
  const name = (id: string) => members.find((m) => m.id === id)?.name ?? "?";
  const moneyLines: string[] = [];
  let shareLine: string | null = null;
  if (expenses.length) {
    const bal = balances(members, expenses);
    // Shares count real bills only; paybacks just move money between people.
    const bills = expenses.filter((e: { source?: string }) => e.source !== "settle");
    const mine = balances(members, bills).find((b) => b.memberId === memberId)!;
    shareLine = `Your share ${money(mine.share, currency)}`;
    for (const t of settle(bal)) {
      if (t.from === memberId) moneyLines.push(`Pay ${name(t.to)} ${money(t.amount, currency)}`);
      if (t.to === memberId) moneyLines.push(`${name(t.from)} pays you ${money(t.amount, currency)}`);
    }
    if (moneyLines.length === 0) moneyLines.push("You're all square");
  }

  return {
    huddleId,
    title: h.title,
    tz: h.tz,
    plan: h.plan as PlanFacts,
    member,
    members,
    tasks: tasks.map((t) => t.body),
    moneyLines,
    shareLine,
  };
}

export { whenLabel as whenText } from "./format";
