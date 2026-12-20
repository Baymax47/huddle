/**
 * The plan's rules, in plain code. The model reads the chat and writes the screen;
 * everything that must be right (stage, conflicts, readiness, why an option fits,
 * who has to do what) is decided here, the same way every time.
 */
import type { Expense, Member, Message, PlanFacts, PlanOption, Task } from "./types";
import { balances, money, settle } from "./split";

export type Stage = "gathering" | "choosing" | "conflict" | "ready";

export interface Person {
  name: string;
  budget_max?: number | null;
  diet?: string | null;
  free_from?: string | null; // HH:MM
  free_until?: string | null; // HH:MM
  in?: boolean | null; // said they're coming
}

export interface Conflict {
  kind: "budget" | "time" | "diet";
  summary: string;
  between: string[];
  choices: string[];
}

const norm = (s: string) => s.trim().toLowerCase();
const minutes = (hhmm?: string | null) => {
  const m = hhmm?.match(/^(\d{1,2}):(\d{2})$/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
const clock = (hhmm: string) => {
  const m = minutes(hhmm)!;
  const h = Math.floor(m / 60);
  const mm = String(m % 60).padStart(2, "0");
  return `${((h + 11) % 12) + 1}${mm === "00" ? "" : `:${mm}`} ${h < 12 ? "am" : "pm"}`;
};
const cur = (n: number, c = "INR") => money(Math.round(n * 100), c);

/** Highest number in a price label like "₹200–400" or "₹1,200 for two". Null for "₹₹" or nothing. */
export function priceCeiling(price?: string): number | null {
  if (!price) return null;
  const nums = [...price.replace(/,/g, "").matchAll(/\d+(\.\d+)?/g)].map((m) => Number(m[0]));
  if (nums.length === 0) return null;
  const top = Math.max(...nums);
  return /for\s*two/i.test(price) ? top / 2 : top;
}

const VEG = /\b(veg|vegetarian|vegan|jain|satvik|sattvik)\b/i;
const MEATY = /\b(steak|steakhouse|bbq|barbecue|grill house|meat|seafood|chicken|kebab|biryani house|non-veg)\b/i;
const wantsVeg = (p: Person) => !!p.diet && /veg|vegan|jain/i.test(p.diet) && !/non/i.test(p.diet);

/** Notes on why each live option fits or fails this group, from code, not the model. */
export function whyItFits(option: PlanOption, people: Person[], _currency = "INR"): string[] {
  const out: string[] = [];
  const text = `${option.name} ${option.detail ?? ""}`;
  const ceiling = priceCeiling(option.price);
  const capped = people.filter((p) => p.budget_max);
  if (ceiling !== null && capped.length) {
    const over = capped.filter((p) => ceiling > (p.budget_max as number));
    if (over.length === 0) out.push(`Fits everyone's budget`);
    else if (over.length === capped.length) out.push(`Over every budget mentioned`);
    else out.push(`Fits all budgets except ${over.map((p) => p.name).join(", ")}'s`);
  }
  const vegPeople = people.filter(wantsVeg);
  if (vegPeople.length) {
    if (VEG.test(text)) out.push(`Veg menu for ${vegPeople.map((p) => p.name).join(", ")}`);
    else if (MEATY.test(text)) out.push(`Meat-heavy: check with ${vegPeople.map((p) => p.name).join(", ")}`);
  }
  const rating = Number(option.rating?.match(/\d(\.\d)?/)?.[0]);
  if (rating >= 4.5) out.push("Top rated");
  return out.slice(0, 3);
}

/** Clashes the group must settle, found by comparing what people said against the plan. */
export function findConflicts(plan: PlanFacts, people: Person[]): Conflict[] {
  const out: Conflict[] = [];
  const currency = plan.currency ?? "INR";
  const options = plan.options ?? [];

  // Budget: the plan asks more than someone's stated cap.
  const budget = plan.budget_per_person ?? null;
  const chosen = plan.place ? options.find((o) => norm(o.name).includes(norm(plan.place!)) || norm(plan.place!).includes(norm(o.name))) : undefined;
  const cost = budget ?? priceCeiling(chosen?.price);
  if (cost) {
    const over = people.filter((p) => p.budget_max && cost > p.budget_max);
    if (over.length) {
      const cap = Math.min(...over.map((p) => p.budget_max as number));
      const cheaper = options.find((o) => {
        const c = priceCeiling(o.price);
        return c !== null && c <= cap && (!chosen || o.name !== chosen.name);
      });
      out.push({
        kind: "budget",
        summary: `${cur(cost, currency)} each is over ${over.map((p) => `${p.name}'s ${cur(p.budget_max as number, currency)}`).join(" and ")} limit.`,
        between: over.map((p) => p.name),
        choices: [
          `Keep it at ${cur(cost, currency)} each`,
          `Cap it at ${cur(cap, currency)} each`,
          ...(cheaper ? [`Switch to ${cheaper.name}`] : []),
        ].slice(0, 3),
      });
    }
  }

  // Time: the plan starts before someone is free, or after they have to leave.
  const start = minutes(plan.time);
  if (start !== null) {
    for (const p of people) {
      const from = minutes(p.free_from);
      const until = minutes(p.free_until);
      if (from !== null && start < from) {
        out.push({
          kind: "time",
          summary: `${p.name} is only free from ${clock(p.free_from!)}, but the plan starts at ${clock(plan.time!)}.`,
          between: [p.name],
          choices: [`Move it to ${clock(p.free_from!)}`, `Keep ${clock(plan.time!)}, ${p.name} joins late`],
        });
      } else if (until !== null && start >= until) {
        out.push({
          kind: "time",
          summary: `${p.name} has to leave by ${clock(p.free_until!)}, and the plan starts at ${clock(plan.time!)}.`,
          between: [p.name],
          choices: [`Start earlier, before ${clock(p.free_until!)}`, `Keep ${clock(plan.time!)} without ${p.name}`],
        });
      }
    }
  }

  // Diet: the chosen place looks meat-heavy and someone is vegetarian.
  const vegPeople = people.filter(wantsVeg);
  if (vegPeople.length && plan.place) {
    const text = `${plan.place} ${chosen?.detail ?? ""}`;
    if (MEATY.test(text) && !VEG.test(text)) {
      const vegOption = options.find((o) => VEG.test(`${o.name} ${o.detail ?? ""}`));
      out.push({
        kind: "diet",
        summary: `${plan.place} looks meat-heavy and ${vegPeople.map((p) => p.name).join(", ")} ${vegPeople.length > 1 ? "are" : "is"} vegetarian.`,
        between: vegPeople.map((p) => p.name),
        choices: [...(vegOption ? [`Switch to ${vegOption.name}`] : []), `Check ${plan.place} has veg mains`, `Pick a veg-friendly place`].slice(0, 3),
      });
    }
  }
  return out.slice(0, 3);
}

export function stageOf(plan: PlanFacts, conflicts: Conflict[]): Stage {
  if (conflicts.length) return "conflict";
  if (plan.date && plan.time && plan.place) return "ready";
  if ((plan.options ?? []).length && !plan.place) return "choosing";
  return "gathering";
}

/** 0-100, from what's actually settled. */
export function readinessOf(plan: PlanFacts, conflicts: Conflict[], members: string[], spoke: Set<string>): number {
  let r = 0;
  if (plan.date) r += 20;
  if (plan.time) r += 15;
  if (plan.place) r += 30;
  if (plan.budget_per_person || (plan.people ?? []).some((p) => p.budget_max)) r += 10;
  if (members.length > 1 && members.every((m) => spoke.has(norm(m)))) r += 15;
  else if (members.length > 1) r += Math.round((15 * members.filter((m) => spoke.has(norm(m))).length) / members.length);
  if (conflicts.length === 0) r += 10;
  // A plan with an open clash is never "nearly ready".
  return Math.min(conflicts.length ? 60 : 100, r);
}

/* ---------- per-person view ---------- */

export interface Move {
  tone: "todo" | "money" | "answer" | "approve" | "clash" | "done";
  text: string;
}

export function myMoves(opts: {
  meId: string;
  plan: PlanFacts;
  members: Member[];
  tasks: Task[];
  expenses: Expense[];
  messages: Message[];
  approved: string[];
}): { mine: Move[]; waiting: { name: string; what: string }[] } {
  const { meId, plan, members, tasks, expenses, messages, approved } = opts;
  const me = members.find((m) => m.id === meId);
  const name = (id: string) => members.find((m) => m.id === id)?.name ?? "someone";
  const spoke = new Set(messages.filter((m) => m.kind !== "system" && m.member_id).map((m) => m.member_id!));
  const people = plan.people ?? [];
  const person = (n?: string) => people.find((p) => n && norm(p.name) === norm(n));
  const currency = expenses[0]?.currency ?? plan.currency ?? "INR";
  const mine: Move[] = [];

  for (const c of plan.conflicts ?? []) {
    if (me && c.between.some((n) => norm(n) === norm(me.name))) mine.push({ tone: "clash", text: `${c.summary} Pick a fix below.` });
  }
  if (!spoke.has(meId)) mine.push({ tone: "answer", text: "Say if you're in, plus your budget and what time works." });
  else {
    const p = person(me?.name);
    const missing = [!p?.budget_max && "your budget", !(p?.free_from || p?.free_until || p?.in) && "what time works"].filter(Boolean);
    if (missing.length && plan.stage !== "ready") mine.push({ tone: "answer", text: `Tell the group ${missing.join(" and ")}.` });
  }
  for (const t of tasks.filter((t) => t.member_id === meId && !t.done)) mine.push({ tone: "todo", text: t.body });
  if (expenses.length) {
    for (const t of settle(balances(members, expenses))) {
      if (t.from === meId) mine.push({ tone: "money", text: `Pay ${name(t.to)} ${money(t.amount, currency)}` });
    }
  }
  if (plan.stage === "ready" && !approved.includes(meId)) mine.push({ tone: "approve", text: "The plan is ready. Approve it if it works for you." });
  if (mine.length === 0) mine.push({ tone: "done", text: "Nothing waiting on you. Sit back." });

  const waiting: { name: string; what: string }[] = [];
  for (const m of members) {
    if (m.id === meId) continue;
    if (!spoke.has(m.id)) waiting.push({ name: m.name, what: "hasn't replied" });
    else if (plan.stage === "ready" && !approved.includes(m.id)) waiting.push({ name: m.name, what: "hasn't approved" });
    else {
      const open = tasks.filter((t) => t.member_id === m.id && !t.done).length;
      if (open) waiting.push({ name: m.name, what: `${open} task${open > 1 ? "s" : ""} open` });
    }
  }
  return { mine: mine.slice(0, 5), waiting };
}

/** People the host should nudge: silent so far, or blocking a clash. */
export function nudgeTargets(plan: PlanFacts, members: Member[], messages: Message[], hostId: string) {
  const spoke = new Set(messages.filter((m) => m.kind !== "system" && m.member_id).map((m) => m.member_id!));
  const aiText = new Map((plan.nudges ?? []).map((n) => [norm(n.name), n.text]));
  return members
    .filter((m) => m.id !== hostId && !spoke.has(m.id))
    .map((m) => ({
      member: m,
      text:
        aiText.get(norm(m.name)) ??
        `Hey ${m.name}! We're sorting out "${plan.title ?? "the plan"}" right now. Are you in? Drop your budget and what time works here:`,
    }));
}
