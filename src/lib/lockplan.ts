import { db } from "@/lib/db";
import { whenLabel } from "@/lib/format";
import { notifyHuddle } from "@/lib/push";
import { money } from "@/lib/split";
import type { LockedPlan, PlanChange, PlanFacts } from "@/lib/types";

/** The few facts people act on. Stored when the plan locks so a later version can say what changed. */
export function snapshotOf(plan: PlanFacts): LockedPlan {
  const where = [plan.place || plan.area, plan.place ? plan.area : null].filter(Boolean).join(", ");
  return {
    when: plan.date || plan.time ? whenLabel(plan) : null,
    where: where || null,
    budget: plan.budget_per_person ? `${money(plan.budget_per_person * 100, plan.currency ?? "INR")} each` : null,
    headcount: plan.headcount ? `${plan.headcount} people` : null,
  };
}

const LABELS: Record<keyof LockedPlan, string> = { when: "When", where: "Where", budget: "Budget", headcount: "Who" };

export function diffPlans(before: LockedPlan, after: LockedPlan): PlanChange[] {
  return (Object.keys(LABELS) as (keyof LockedPlan)[])
    .filter((k) => (before[k] ?? null) !== (after[k] ?? null))
    .map((k) => ({ label: LABELS[k], from: before[k] ?? "Not set", to: after[k] ?? "Not set" }));
}

export function changeLine(changes: PlanChange[]): string {
  return changes.map((c) => `${c.label}: ${c.from} \u2192 ${c.to}`).join(" \u00b7 ");
}

/**
 * Lock a huddle. On a re-lock (version 2+) it records what changed since the last locked version,
 * posts that in the chat and alerts everyone.
 */
export async function lockHuddle(id: string, actorId: string | null, firstLockMessage: string) {
  const sql = db();
  const [h] = await sql`select title, plan, locked_plan, version from huddles where id = ${id}`;
  if (!h) return null;
  const snap = snapshotOf(h.plan as PlanFacts);
  const relock = (h.version as number) > 1 && h.locked_plan;
  const changes = relock ? diffPlans(h.locked_plan as LockedPlan, snap) : [];
  await sql`update huddles set stage = 'locked', locked_at = now(), planning_until = null,
            locked_plan = ${JSON.stringify(snap)}::jsonb, changes = ${JSON.stringify(changes)}::jsonb, reopened = null
            where id = ${id}`;
  const msg = !relock
    ? firstLockMessage
    : changes.length
      ? `Plan locked again (version ${h.version}). What changed: ${changeLine(changes)}`
      : `Plan locked again (version ${h.version}). Nothing in the plan changed.`;
  await sql`insert into messages (huddle_id, member_id, body, kind) values (${id}, null, ${msg}, 'system')`;
  if (relock) {
    await notifyHuddle(id, actorId, {
      title: `${h.title}: plan locked again`,
      body: changes.length ? `${changeLine(changes)}. Your ticket is updated.` : "Nothing changed. Same plan as before.",
      url: `/h/${id}`,
    });
  }
  return { version: h.version as number, changes };
}

/** Reopen a locked plan: the chat comes back, approvals reset, and everyone else gets an alert. */
export async function reopenHuddle(id: string, actor: { id: string; name: string }, reason: string) {
  const sql = db();
  const reopened = { by: actor.id, name: actor.name, reason, at: new Date().toISOString() };
  const [h] = await sql`update huddles set stage = 'planning', locked_at = null, approved = '{}', version = version + 1,
                        reopened = ${JSON.stringify(reopened)}::jsonb, changes = null
                        where id = ${id} and stage <> 'planning' returning title, version`;
  if (!h) return null;
  await sql`insert into messages (huddle_id, member_id, body, kind)
            values (${id}, null, ${`${actor.name} reopened the plan. Everyone who turned on alerts has been told.`}, 'system')`;
  // The reason goes in as a normal message from them, so the planner reads it like anything else said in the chat.
  await sql`insert into messages (huddle_id, member_id, body, kind) values (${id}, ${actor.id}, ${reason}, 'chat')`;
  const notified = await notifyHuddle(id, actor.id, {
    title: `${h.title} is open again`,
    body: `${actor.name}: \u201c${reason}\u201d Tap to see what's changing.`,
    url: `/h/${id}`,
  });
  return { version: h.version as number, notified };
}
