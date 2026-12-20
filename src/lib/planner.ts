import { createParser } from "@openuidev/lang-core";
import { promptLibrary } from "@/openui/server-prompt";
import { db } from "./db";
import { shortId } from "./ids";
import * as monid from "./monid";
import { chat, cleanProgram, parseJson } from "./nebius";
import {
  EXTRACT_SYSTEM,
  MONID_INPUT_SYSTEM,
  OPTIONS_SYSTEM,
  UI_EXAMPLE,
  UI_PREAMBLE,
  UI_RULES,
  extractUser,
} from "./prompts";
import { findConflicts, readinessOf, stageOf, whyItFits, type Person } from "./rules";
import type { PlanFacts, PlanOption } from "./types";

interface Extracted extends PlanFacts {
  tasks?: { who: string | null; text: string }[];
  expenses?: { paid_by: string; amount: number; label: string; split_between?: string[] }[];
}

const uiParser = createParser(promptLibrary.toJSONSchema(), "Board");

/** Real OpenUI parse: a Board root, complete, no errors, no dangling references. */
function isValidProgram(program: string): boolean {
  if (!program) return false;
  try {
    const r = uiParser.parse(program);
    const m = r.meta;
    return r.root?.typeName === "Board" && !m.incomplete && m.errors.length === 0 && m.unresolved.length === 0;
  } catch {
    return false;
  }
}

const uiSystemPrompt = promptLibrary.prompt({
  preamble: UI_PREAMBLE,
  additionalRules: UI_RULES,
  examples: [UI_EXAMPLE],
});

function todayIn(tz: string): string {
  const d = new Date();
  const date = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  const weekday = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "long" }).format(d);
  return `${date} (${weekday})`;
}

/** The next 14 days with weekday names, computed in code: models get weekdays wrong. */
function calendarIn(tz: string): string {
  const fmtDate = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" });
  const fmtDay = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short" });
  const out: string[] = [];
  for (let i = 0; i < 14; i++) {
    const d = new Date(Date.now() + i * 86400000);
    out.push(`${fmtDay.format(d)} ${fmtDate.format(d)}${i === 0 ? " (today)" : i === 1 ? " (tomorrow)" : ""}`);
  }
  return out.join(", ");
}

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

/** If the latest weekday named in the chat disagrees with the model's date, use the next such day. */
function fixWeekday(date: string | null, transcript: string, tz: string): string | null {
  const re = /\b(sun|mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?)(?:day)?\b/gi;
  let last: string | null = null;
  for (const m of transcript.matchAll(re)) last = m[1].toLowerCase();
  if (!last) return date;
  const want = WEEKDAYS.findIndex((d) => d.startsWith(last!.slice(0, 3)));
  if (want < 0) return date;
  const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" });
  const dayOf = (iso: string) => new Date(`${iso}T12:00:00Z`).getUTCDay();
  if (date && /^\d{4}-\d{2}-\d{2}$/.test(date) && dayOf(date) === want) return date;
  const today = fmt.format(new Date());
  // Keep a correct-weekday date a week or more out (e.g. "next Friday"); otherwise take the next one from today.
  const base = date && date > today ? date : today;
  for (let i = 0; i < 7; i++) {
    const d = new Date(`${base}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + i);
    const iso = d.toISOString().slice(0, 10);
    if (d.getUTCDay() === want && iso >= today) return iso;
  }
  return date;
}

const q = (s: unknown) => JSON.stringify(String(s ?? ""));

/** A plain plan screen built in code for the current stage, used only when the model's screen won't parse twice. */
function fallbackProgram(plan: PlanFacts, members: string[], taskCount: number, expenseCount: number): string {
  const when = [plan.date, plan.time].filter(Boolean).join(" ") || "Not decided";
  const where = plan.place || plan.area || "Not decided";
  const budget = plan.budget_per_person ? `${plan.currency ?? "INR"} ${plan.budget_per_person} each` : "Not set";
  const lines = [
    `head = Headline(${q(plan.title || "The plan")}, ${q(`${members.length} in the huddle`)})`,
    `f1 = Fact("When", ${q(when)}, ${q(plan.date ? "set" : "pending")})`,
    `f2 = Fact("Where", ${q(where)}, ${q(plan.place ? "set" : "pending")})`,
    `f3 = Fact("Budget", ${q(budget)}, ${q(plan.budget_per_person ? "set" : "pending")})`,
    `f4 = Fact("Who", ${q(members.join(", "))}, "set")`,
    `facts = Facts([f1, f2, f3, f4])`,
    `meter = Meter("Ready to lock", ${Math.round(plan.readiness ?? 0)})`,
  ];
  const kids = ["head"];
  (plan.conflicts ?? []).forEach((c, i) => {
    lines.push(`c${i} = Clash(${q(c.kind === "time" ? "Time clash" : c.kind === "diet" ? "Food clash" : "Budget clash")}, ${q(c.summary)}, [${c.choices.map(q).join(", ")}])`);
    kids.push(`c${i}`);
  });
  if (plan.stage === "ready") {
    lines.push(`ticket = TicketPreview()`);
    kids.push("ticket");
  }
  const question = plan.open_questions?.[0];
  if (plan.stage === "gathering" && question) {
    lines.push(`ask = Ask(${q(question)}, ["Yes", "No", "Not sure yet"])`);
    kids.push("ask");
  }
  kids.push("facts", "meter");
  const opts = (plan.options ?? []).slice(0, 3);
  if (opts.length && !plan.place) {
    opts.forEach((o, i) => lines.push(`o${i} = Option(${q(o.name)}, ${q(o.detail)}, ${q(o.price)}, ${q(o.rating)}, "", ${q(o.url)})`));
    lines.push(`opts = Options("Places that fit", [${opts.map((_, i) => `o${i}`).join(", ")}])`);
    kids.push("opts");
  }
  if (taskCount) {
    lines.push(`tasks = Tasks()`);
    kids.push("tasks");
  }
  if (expenseCount) {
    lines.push(`split = Split()`);
    kids.push("split");
  }
  return [`root = Board([${kids.join(", ")}])`, ...lines].join("\n");
}

const norm = (s: string) => s.trim().toLowerCase();

/** Try to claim the planning slot. Returns false if another run is going or nothing is new. */
export async function claim(huddleId: string, force = false): Promise<{ ok: boolean; through: number }> {
  const sql = db();
  const rows = await sql`
    update huddles h set planning_until = now() + interval '75 seconds'
    where h.id = ${huddleId} and h.stage = 'planning'
      and (h.planning_until is null or h.planning_until < now())
      and (
        (${force} and h.updated_at < now() - interval '10 seconds')
        or exists (select 1 from messages m where m.huddle_id = h.id and m.kind = 'chat' and m.id > h.planned_through)
      )
    returning (select coalesce(max(id), 0) from messages where huddle_id = h.id)::bigint as through`;
  if (rows.length === 0) return { ok: false, through: 0 };
  return { ok: true, through: Number(rows[0].through) };
}

async function release(huddleId: string, fields: { through?: number; error?: string | null }) {
  const sql = db();
  if (fields.through !== undefined) {
    await sql`update huddles set planning_until = null, planned_through = greatest(planned_through, ${fields.through}),
              plan_error = ${fields.error ?? null}, updated_at = now() where id = ${huddleId}`;
  } else {
    await sql`update huddles set planning_until = null, plan_error = ${fields.error ?? null} where id = ${huddleId}`;
  }
}

export async function runPlanner(huddleId: string, through: number): Promise<void> {
  const sql = db();
  const t0 = Date.now();
  const mark: Record<string, number> = {};
  try {
    const [h] = await sql`select title, plan, plan_ui, tz from huddles where id = ${huddleId}`;
    const members = (await sql`select id, name from members where huddle_id = ${huddleId} order by joined_at`) as {
      id: string;
      name: string;
    }[];
    const msgs = (await sql`
      select m.body, mem.name from messages m left join members mem on mem.id = m.member_id
      where m.huddle_id = ${huddleId} and m.kind = 'chat' and m.id <= ${through} order by m.id desc limit 120`) as { body: string; name: string | null }[];
    msgs.reverse();
    const transcript = msgs
      .map((m) => `${m.name ?? "Someone"}: ${m.body}`)
      .join("\n");

    const previous: PlanFacts = { ...(h.plan as PlanFacts), title: (h.plan as PlanFacts).title ?? h.title };
    const { options: prevOptions, monid: prevMonid, ...prevFacts } = previous;

    // 1. Nebius reads the chat and returns structured plan fields.
    const extracted = parseJson<Extracted>(
      await chat(
        [
          { role: "system", content: EXTRACT_SYSTEM },
          {
            role: "user",
            content: extractUser({
              today: todayIn(h.tz),
              calendar: calendarIn(h.tz),
              tz: h.tz,
              members: members.map((m) => m.name),
              previous: prevFacts,
              transcript,
            }),
          },
        ],
        { json: true, maxTokens: 1800 },
      ),
    );

    mark.extract = Date.now() - t0;

    // Weekdays are computed in code: if the chat names a weekday, the date must land on it.
    extracted.date = fixWeekday(extracted.date ?? null, transcript, h.tz);

    const byName = new Map(members.map((m) => [norm(m.name), m.id]));
    const idFor = (name: string | null | undefined) => (name ? byName.get(norm(name)) ?? null : null);

    // 2. Tasks and expenses: replace with the full current list, keeping done flags.
    const oldTasks = (await sql`select body, done, member_id from tasks where huddle_id = ${huddleId}`) as {
      body: string;
      done: boolean;
      member_id: string | null;
    }[];
    const doneSet = new Set(oldTasks.filter((t) => t.done).map((t) => norm(t.body)));
    // A bill is kept only if the payer actually wrote that amount in the chat. The model sometimes invents
    // one from the budget x headcount ("I'll book the table" -> a made-up 3,600), which would put fake debts on tickets.
    const saidBy = new Map<string, string>();
    for (const m of msgs) if (m.name) saidBy.set(norm(m.name), `${saidBy.get(norm(m.name)) ?? ""} ${m.body}`);
    // Tasks come from what people volunteered. A task is kept only if most of its words were really said in the
    // chat ("I'll bring the cake" -> "Bring the cake"), so made-up jobs like "Find and suggest restaurants" or
    // "Confirm the advance covers..." never reach anyone's ticket.
    const chatText = msgs.map((m) => m.body).join(" ").toLowerCase().replace(/(\d),(?=\d)/g, "$1");
    const STOP = new Set(["the", "and", "for", "with", "ill", "will", "can", "some", "our", "their", "everyone", "group", "all"]);
    const META = /^(confirm|check|verify|ensure|make sure|remind|follow up|finali[sz]e|decide|discuss|coordinate|review|double[- ]check)\b/i;
    const said = (w: string) => chatText.includes(w) || chatText.includes(w.replace(/(ing|ed|es|s)$/, ""));
    const tasks = (extracted.tasks ?? [])
      .filter((t) => t?.text)
      .filter((t) => {
        const verb = t.text.trim().match(META)?.[1]?.toLowerCase();
        if (verb && !chatText.includes(verb.split(/[\s-]/)[0].slice(0, 6))) return false;
        // Money is an expense on the ticket, never a task ("Confirm the ₹1,200 advance covers..." is not a job).
        if (/[\u20b9$\u20ac\u00a3]|\b(rs|inr)\b|\d{3,}/i.test(t.text.replace(/(\d),(?=\d)/g, "$1"))) return false;
        const ws = t.text
          .toLowerCase()
          .replace(/[^a-z0-9\u20b9 ]/g, " ")
          .split(/\s+/)
          .filter((w) => w.length > 2 && !STOP.has(w));
        return ws.length > 0 && ws.filter(said).length / ws.length >= 0.5;
      })
      .slice(0, 20);
    const wrote = (name: string, amount: number) => {
      const text = (saidBy.get(norm(name)) ?? "").replace(/(\d),(?=\d)/g, "$1");
      const n = Math.round(amount);
      return new RegExp(`(^|[^\\d])${n}(?!\\d)`).test(text) || (n % 1000 === 0 && new RegExp(`(^|[^\\d.])${n / 1000}\\s?k\\b`, "i").test(text));
    };
    // The model is asked for the full task list each time but sometimes leaves one out. A task from before is kept
    // (with its owner and tick) unless a new task clearly replaces it, so nobody's job silently disappears.
    const words = (t: string) =>
      new Set(
        t
          .toLowerCase()
          .replace(/[^a-z0-9 ]/g, " ")
          .split(/\s+/)
          .filter((w) => w.length > 2 && !["ill", "the", "and", "for", "will", "can"].includes(w)),
      );
    const same = (a: string, b: string) => {
      const x = words(a),
        y = words(b);
      const both = [...x].filter((w) => y.has(w)).length;
      return both > 0 && both / new Set([...x, ...y]).size >= 0.5;
    };
    const keptTasks = oldTasks.filter((o) => !tasks.some((t) => same(t.text, o.body))).slice(0, Math.max(0, 20 - tasks.length));
    const expenses = (extracted.expenses ?? [])
      .filter((e) => e && idFor(e.paid_by) && Number(e.amount) > 0 && wrote(e.paid_by, Number(e.amount)))
      .slice(0, 30);
    const currency = (extracted.currency || previous.currency || "INR").toUpperCase().slice(0, 3);

    await sql.transaction([
      sql`delete from tasks where huddle_id = ${huddleId}`,
      ...tasks.map(
        (t) => sql`insert into tasks (id, huddle_id, member_id, body, done)
                   values (${shortId(12)}, ${huddleId}, ${idFor(t.who)}, ${String(t.text).slice(0, 140)}, ${doneSet.has(norm(t.text))})`,
      ),
      ...keptTasks.map(
        (o) => sql`insert into tasks (id, huddle_id, member_id, body, done)
                   values (${shortId(12)}, ${huddleId}, ${o.member_id}, ${o.body}, ${o.done})`,
      ),
      sql`delete from expenses where huddle_id = ${huddleId} and source = 'chat'`,
      ...expenses.map((e) => {
        const split = (e.split_between ?? []).map((n) => idFor(n)).filter(Boolean) as string[];
        return sql`insert into expenses (id, huddle_id, paid_by, amount_minor, label, split_between, currency)
                   values (${shortId(12)}, ${huddleId}, ${idFor(e.paid_by)}, ${Math.round(Number(e.amount) * 100)},
                           ${String(e.label || "something").slice(0, 60)}, ${split}, ${currency})`;
      }),
    ]);

    let options: PlanOption[] = prevOptions ?? [];
    let monidSource = prevMonid ?? null;
    const search = extracted.search?.trim() || null;

    const { tasks: _t, expenses: _e, conflicts: _modelConflicts, ...facts } = extracted;
    // Guard against a model that rambles into a field: keep the old title if the new one isn't a title.
    if (!facts.title || facts.title.length > 80) facts.title = previous.title;

    // Clash fixes are fixed sentences built in rules.ts, and a tap posts "Let's go with: <choice>". They are applied
    // here in code so a fix always lands, unless someone changed that same thing again later in the chat.
    const accepted = new Set<string>();
    const decided: NonNullable<PlanFacts["sources"]> = {};
    const low = (t: string) => t.toLowerCase().replace(/\s+/g, " ").trim();
    const to24 = (t: string) => {
      const m = t.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)/i);
      if (!m) return null;
      const h = (+m[1] % 12) + (m[3].toLowerCase() === "pm" ? 12 : 0);
      return `${String(h).padStart(2, "0")}:${m[2] ?? "00"}`;
    };
    msgs.forEach((m, i) => {
      const choice = m.body.match(/^let'?s go with:\s*(.+)$/i)?.[1]?.trim();
      if (!choice || !m.name) return;
      const later = msgs
        .slice(i + 1)
        .map((x) => x.body)
        .join(" \n ");
      const amount = choice.match(/^(?:keep|cap) it at\s+\D{0,4}?([\d,]+(?:\.\d+)?)\s+each$/i);
      if (amount && !/(\u20b9|\brs\.?\s?\d|\binr\b|\bbudget\b|\beach\b|per person|\d\s?k\b)/i.test(later)) {
        facts.budget_per_person = Number(amount[1].replace(/,/g, ""));
        decided.budget = { by: m.name, quote: m.body };
      }
      const move = choice.match(/^move it to (.+)$/i);
      const moved = move ? to24(move[1]) : null;
      if (moved && !/\b\d{1,2}(:\d{2})?\s?(am|pm)\b/i.test(later)) {
        facts.time = moved;
        decided.time = { by: m.name, quote: m.body };
      }
      const sw = choice.match(/^switch to (.+)$/i)?.[1];
      const known = sw ? (prevOptions ?? []).find((o) => low(o.name) === low(sw)) : undefined;
      if (known && !msgs.slice(i + 1).some((x) => /^let'?s go with:\s*switch to/i.test(x.body))) {
        facts.place = known.name;
        decided.place = { by: m.name, quote: m.body };
      }
      if (/^keep /i.test(choice)) accepted.add(low(choice));
    });

    // People: only real members, one entry each.
    const canon = new Map(members.map((m) => [norm(m.name), m.name]));
    const people: Person[] = [];
    // A person's own diet or spending cap is kept only if they said it themselves: the model sometimes
    // copies one person's diet onto the host or another member.
    const DIET = /\b(veg|vegetarian|vegan|jain|halal|kosher|pork|beef|meat|gluten|dairy|lactose|allerg\w*|nuts?|eggs?|seafood|fish|non-?veg)\b/i;
    for (const p of extracted.people ?? []) {
      const n = p?.name && canon.get(norm(p.name));
      if (!n || people.some((x) => x.name === n)) continue;
      const own = saidBy.get(norm(n)) ?? "";
      let budgetMax = Number(p.budget_max) > 0 && wrote(n, Number(p.budget_max)) ? Number(p.budget_max) : null;
      // "Rs 1,000 each for everyone?" is a proposal for the group, not this person's own limit. The model sometimes
      // files it as their limit, which hides the group budget and the clash with whoever can't afford it.
      if (budgetMax !== null && !facts.budget_per_person && !decided.budget) {
        const sentence = msgs
          .filter((m) => m.name === n)
          .flatMap((m) => m.body.replace(/(\d),(?=\d)/g, "$1").split(/[.!?\n]+/).map((x) => ({ x, m })))
          .reverse()
          .find(({ x }) => new RegExp(`(^|[^\\d])${budgetMax}(?!\\d)`).test(x));
        const group = /\b(each|per person|per head|pp|for everyone|for all of us|a head)\b/i;
        const personal = /\b(for me|my (max|budget|limit)|i can'?t|i can only|nothing over|not more than|max for me|i'?m (only|okay|ok|fine) with)\b/i;
        if (sentence && group.test(sentence.x) && !personal.test(sentence.x)) {
          facts.budget_per_person = budgetMax;
          decided.budget = { by: n, quote: sentence.m.body.slice(0, 200) };
          budgetMax = null;
        }
      }
      people.push({
        name: n,
        budget_max: budgetMax,
        diet: p.diet && DIET.test(own) ? String(p.diet).slice(0, 40) : null,
        free_from: /^\d{1,2}:\d{2}$/.test(p.free_from ?? "") ? p.free_from : null,
        free_until: /^\d{1,2}:\d{2}$/.test(p.free_until ?? "") ? p.free_until : null,
        in: typeof p.in === "boolean" ? p.in : null,
      });
    }

    // Sources: keep a "set by" tag only when the quoted words really are in that person's messages.
    const flat = (t: string) => t.toLowerCase().replace(/\s+/g, " ").trim();
    const sources: NonNullable<PlanFacts["sources"]> = {};
    for (const [field, src] of Object.entries(extracted.sources ?? {})) {
      const by = src?.by && canon.get(norm(src.by));
      const quote = flat(String(src?.quote ?? ""));
      if (!by || quote.length < 2) continue;
      const hit = [...msgs].reverse().find((m) => m.name === by && flat(m.body).includes(quote));
      if (hit) sources[field] = { by, quote: hit.body.slice(0, 200) };
    }
    Object.assign(sources, decided);

    const spoke = new Set(msgs.map((m) => norm(m.name ?? "")));
    const nudges = (extracted.nudges ?? [])
      .filter((n) => n?.name && canon.has(norm(n.name)) && n.text)
      .map((n) => ({ name: canon.get(norm(n.name))!, text: String(n.text).slice(0, 200) }));

    // Options can change after the Monid search, so the plan is assembled by a function and built twice.
    const build = (raw: PlanOption[], source: typeof monidSource) => {
      const opts = (extracted.place ? raw.slice(0, 2) : raw).map((o) => ({ ...o, why: whyItFits(o, people, currency) }));
      const draft: PlanFacts = { ...facts, currency, search, options: opts, people };
      // A clash the group already settled with a "Keep ..." choice stays settled.
      const conflicts = findConflicts(draft, people).filter((c) => !c.choices.some((x) => accepted.has(low(x))));
      const stage = stageOf(draft, conflicts);
      const plan: PlanFacts = {
        ...draft,
        monid: source,
        sources,
        nudges,
        conflicts,
        stage,
        readiness: readinessOf(draft, conflicts, members.map((m) => m.name), spoke),
      };
      return { plan, conflicts, stage };
    };
    let { plan, conflicts, stage } = build(options, monidSource);

    // A changed date, time or place means earlier approvals no longer stand.
    const changed = ["date", "time", "place"].some(
      (k) => (previous as Record<string, unknown>)[k] !== (plan as Record<string, unknown>)[k],
    );
    if (changed) await sql`update huddles set approved = '{}' where id = ${huddleId} and stage = 'planning'`;
    mark.facts = Date.now() - t0;

    // Show the new facts now; the model's screen below takes a while. Your-move, clashes and approvals read these
    // directly. A brand-new huddle also gets the code-built screen straight away instead of an empty panel.
    if (h.plan_ui) {
      await sql`update huddles set plan = ${JSON.stringify(plan)}::jsonb where id = ${huddleId} and stage = 'planning'`;
    } else {
      const early = fallbackProgram(plan, members.map((m) => m.name), tasks.length, expenses.length);
      await sql`update huddles set plan = ${JSON.stringify(plan)}::jsonb, plan_ui = ${early} where id = ${huddleId} and stage = 'planning'`;
    }

    // 3. Monid: fetch real options when the group needs them and the need changed. Runs after the facts are
    // already on screen, so the group isn't waiting on the search to see what was decided.
    if (search && (search !== previous.search || options.length === 0)) {
      try {
        const found = await findOptions(huddleId, search, extracted.kind ?? previous.kind ?? "other");
        if (found) {
          options = found.options;
          monidSource = found.source;
          ({ plan, conflicts, stage } = build(options, monidSource));
          await sql`update huddles set plan = ${JSON.stringify(plan)}::jsonb where id = ${huddleId} and stage = 'planning'`;
        }
      } catch (err) {
        console.error("[monid]", err);
      }
    }
    mark.monid = Date.now() - t0;

    // 4. Nebius writes the plan screen in OpenUI Lang with our components. One retry, then a code-built screen.
    const { options: _o, sources: _s, nudges: _n, people: _p, ...shown } = plan;
    const uiUser = `STAGE: ${stage}
CONFLICTS (use these exact choices in Clash cards): ${JSON.stringify(conflicts)}
PEOPLE: ${JSON.stringify(people)}
PLAN JSON: ${JSON.stringify(shown)}
LIVE OPTIONS (from Monid): ${JSON.stringify((plan.options ?? []).slice(0, 4).map(({ why: _w, ...o }) => o))}
MEMBERS: ${members.map((m) => m.name).join(", ")}
TASK_COUNT: ${tasks.length}
EXPENSE_COUNT: ${expenses.length}`;
    const isValid = isValidProgram;
    let program = "";
    for (let attempt = 0; attempt < 2 && !isValid(program); attempt++) {
      try {
        program = cleanProgram(
          await chat(
            [
              { role: "system", content: uiSystemPrompt },
              {
                role: "user",
                content: attempt === 0 ? uiUser : `${uiUser}\n\nReply with ONLY the OpenUI Lang program. The first line must be: root = Board([...])`,
              },
            ],
            { maxTokens: 2000, temperature: attempt === 0 ? 0.3 : 0.1 },
          ),
        );
      } catch (err) {
        console.error("[planner ui]", err);
      }
      if (!isValid(program)) console.error("[planner ui] unparsable", attempt, program.slice(0, 300));
    }
    const valid = isValid(program);
    if (!valid) program = fallbackProgram(plan, members.map((m) => m.name), tasks.length, expenses.length);
    await sql`update huddles set plan = ${JSON.stringify(plan)}::jsonb, plan_ui = ${program},
              title = ${(plan.title || h.title).slice(0, 140)} where id = ${huddleId} and stage = 'planning'`;
    // ^ If someone locked while this run was thinking, the locked plan wins and this result is dropped.
    await release(huddleId, { through, error: null });
    mark.total = Date.now() - t0;
    console.log("[planner timing ms]", huddleId, JSON.stringify(mark));
  } catch (err) {
    console.error("[planner]", err);
    await release(huddleId, { error: err instanceof Error ? err.message.slice(0, 300) : "Planner failed." });
    throw err;
  }
}

/** Monid: known-good endpoint first, then discover (free) -> inspect (free) -> run (paid, capped, cached). */
interface Pick {
  provider: string;
  endpoint: string;
  description: string;
  input: Record<string, unknown>;
}

/**
 * Google Maps returns nothing for "open late" or "Friday 9 pm 800 budget": times, days and budgets
 * narrow the search, and budget and diet are checked in code afterwards anyway. Keep just what + where.
 */
export function mapsQuery(need: string): string {
  return need
    .replace(/[\u20b9$\u20ac\u00a3]\s?\d[\d,.]*k?/gi, " ")
    .replace(/\b(rs\.?|inr|usd)\s?\d[\d,.]*k?\b/gi, " ")
    .replace(/\b\d[\d,.]*\s?(k|rs|rupees|inr|bucks|dollars|euros?)?\s?(per person|per head|each|pp|budget)\b/gi, " ")
    .replace(/\b\d{1,2}(:\d{2})?\s?(am|pm)\b/gi, " ")
    .replace(/\b(open (late|now|till late)|late[- ]night|open|tonight|today|tomorrow|this weekend|weekend|(mon|tues|wednes|thurs|fri|satur|sun)days?|budget|under|below|within|per person|per head|each|pp|available|booking|reservations?|(jan|febr)uary|march|april|may|june|july|august|september|october|november|december)\b/gi, " ")
    .replace(/\b\d+\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** A broader retry: the type of place plus the proper-noun place names (e.g. "restaurants Indiranagar Bangalore"). */
function broaderQuery(q: string): string | null {
  const type = q.match(/\b(restaurants?|cafes?|bars?|pubs?|hotels?|resorts?|parks?|venues?|clubs?|bowling|karaoke|homestays?|villas?)\b/i)?.[0] ?? "restaurants";
  const places = q.split(" ").filter((w) => /^[A-Z]/.test(w) && w.toLowerCase() !== type.toLowerCase());
  const broader = [type, ...places].join(" ");
  return places.length && broader.toLowerCase() !== q.toLowerCase() ? broader : null;
}

function preferred(kind: string, need: string): Pick {
  return ["movie", "concert"].includes(kind)
    ? {
        provider: "surf",
        endpoint: "/search/web",
        description: "Web search",
        input: { queryParams: { q: need.slice(0, 100), limit: 8 } },
      }
    : {
        provider: "litescrape",
        endpoint: "/google/maps",
        description: "Google Maps places search",
        input: { queryParams: { q: mapsQuery(need) || need, type: "search", hl: "en" } },
      };
}

function toolFor(kind: string): string {
  return ["movie", "concert"].includes(kind)
    ? "web search for current listings by keyword"
    : "Google Maps places search by keyword and location with ratings";
}

interface MapsPlace {
  title?: string;
  rating?: number;
  reviews?: number;
  type?: string;
  address?: string;
  price?: string;
  place_id?: string;
  website?: string;
  permanently_closed?: boolean;
}

/** Google Maps results map straight to options in code: no model, so no invented places. */
function fromMaps(output: unknown): PlanOption[] | null {
  const places = (output as { local_results?: MapsPlace[] } | null)?.local_results;
  if (!Array.isArray(places)) return null;
  return places
    .filter((p) => p.title && !p.permanently_closed)
    .slice(0, 6)
    .map((p) => {
      const street = (p.address ?? "").split(",").slice(-5, -3).join(",").trim();
      return {
        name: p.title!,
        detail: [p.type, street].filter(Boolean).join(" \u00b7 "),
        rating: p.rating ? `${p.rating}\u2605${p.reviews ? ` (${p.reviews})` : ""}` : undefined,
        price: p.price || undefined,
        url: p.place_id
          ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.title!)}&query_place_id=${p.place_id}`
          : p.website,
      };
    });
}

async function toOptions(need: string, output: unknown): Promise<PlanOption[]> {
  const mapped = fromMaps(output);
  if (mapped) return mapped;
  const raw = JSON.stringify(output ?? "").slice(0, 14000);
  if (raw.length < 20) return [];
  const parsed = parseJson<{ options?: PlanOption[] }>(
    await chat(
      [
        { role: "system", content: OPTIONS_SYSTEM },
        { role: "user", content: `NEED: ${need}\nDATA: ${raw}` },
      ],
      { json: true, maxTokens: 1200 },
    ),
  );
  return (parsed.options ?? []).filter((o) => o?.name).slice(0, 6);
}

async function findOptions(
  huddleId: string,
  need: string,
  kind: string,
): Promise<{ options: PlanOption[]; source: NonNullable<PlanFacts["monid"]> } | null> {
  const first = preferred(kind, need);
  const q = (first.input.queryParams as { q?: string } | undefined)?.q;
  const retry = first.provider === "litescrape" && typeof q === "string" ? broaderQuery(q) : null;
  for (const input of retry ? [first.input, { queryParams: { ...(first.input.queryParams as object), q: retry } }] : [first.input]) {
    try {
      const { output } = await monid.run(huddleId, first.provider, first.endpoint, input);
      const options = await toOptions(need, output);
      if (options.length) {
        return { options, source: { provider: first.provider, endpoint: first.endpoint, description: first.description } };
      }
      console.warn("[monid preferred] no options for", JSON.stringify(input));
    } catch (err) {
      console.error("[monid preferred]", first.provider, first.endpoint, err);
      if (err instanceof Error && err.message.includes("budget")) return null;
    }
  }

  const results = await monid.discover(toolFor(kind), 8);
  const candidates = results
    .filter((r) => monid.affordable(r.price) && !(r.provider === first.provider && r.endpoint === first.endpoint))
    .slice(0, 2);

  for (const c of candidates) {
    try {
      const spec = await monid.inspect(c.provider, c.endpoint);
      const input = parseJson<Record<string, unknown>>(
        await chat(
          [
            { role: "system", content: MONID_INPUT_SYSTEM },
            {
              role: "user",
              content: `NEED: ${need}\nENDPOINT: ${c.provider}${c.endpoint} \u2014 ${spec.description}\nNOTES: ${(spec.notes ?? []).join(" | ")}\nINPUT SCHEMA: ${JSON.stringify(spec.input ?? {}).slice(0, 6000)}`,
            },
          ],
          { json: true, maxTokens: 500 },
        ),
      );
      const { output } = await monid.run(huddleId, c.provider, c.endpoint, input, c.price?.amount?.value ?? 0);
      const options = await toOptions(need, output);
      if (options.length) {
        return { options, source: { provider: c.provider, endpoint: c.endpoint, description: c.description } };
      }
    } catch (err) {
      console.error("[monid candidate]", c.provider, c.endpoint, err);
      if (err instanceof Error && err.message.includes("budget")) break;
    }
  }
  return null;
}
