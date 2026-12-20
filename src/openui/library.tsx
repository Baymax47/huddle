"use client";

import { createLibrary, defineComponent } from "@openuidev/react-lang";
import { useEffect, useId, useState, type CSSProperties } from "react";
import { whenLabel } from "@/lib/format";
import { balances, money, settle } from "@/lib/split";
import { usePlan } from "./context";
import { GROUPS, ORDER, specs } from "./spec";

/** Only http(s) links from live results; anything else (javascript:, data:) is dropped. */
function safeUrl(url?: string): string | undefined {
  if (!url) return undefined;
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : undefined;
  } catch {
    return undefined;
  }
}

function ChoiceButtons({
  choices,
  prefix,
  message,
}: {
  choices: string[];
  prefix?: string;
  /** Text posted to the chat for a tapped choice. Defaults to prefix + choice. */
  message?: (choice: string) => string;
}) {
  const { send, locked } = usePlan();
  const [sent, setSent] = useState<string | null>(null);
  return (
    <div className="ou-choices">
      {choices.map((c) => (
        <button
          key={c}
          className="b-btn b-btn-sm"
          aria-pressed={sent === c}
          disabled={locked || sent !== null}
          onClick={async () => {
            setSent(c);
            try {
              await send(message ? message(c) : `${prefix ?? ""}${c}`);
            } catch {
              setSent(null);
            }
          }}
        >
          {c}
        </button>
      ))}
    </div>
  );
}

const Board = defineComponent({
  name: "Board",
  props: specs.Board.props,
  description: specs.Board.description,
  component: ({ props, renderNode }) => <div className="ou-board">{renderNode(props.children)}</div>,
});

const Row = defineComponent({
  name: "Row",
  props: specs.Row.props,
  description: specs.Row.description,
  component: ({ props, renderNode }) => <div className="ou-row">{renderNode(props.children)}</div>,
});

const Headline = defineComponent({
  name: "Headline",
  props: specs.Headline.props,
  description: specs.Headline.description,
  component: ({ props }) => (
    <header className="ou-headline">
      <h2>{props.title}</h2>
      {props.line && <p>{props.line}</p>}
    </header>
  ),
});

/** Fact labels mapped to the source keys the planner verifies. */
const SOURCE_KEY: Record<string, string> = {
  when: "date", date: "date", day: "date", time: "time", start: "time",
  where: "place", place: "place", venue: "place", area: "area",
  budget: "budget", cost: "budget", price: "budget", who: "headcount", people: "headcount", headcount: "headcount",
};
// Last value shown per label, kept across re-renders so a changed fact can flash.
const lastValue = new Map<string, string>();

function FactView({ label, value, status }: { label: string; value: string; status?: string }) {
  const { plan } = usePlan();
  const key = SOURCE_KEY[label.trim().toLowerCase()];
  const src = key ? plan.sources?.[key] ?? (key === "place" ? plan.sources?.area : undefined) : undefined;
  const [open, setOpen] = useState(false);
  const [flash, setFlash] = useState(false);
  const id = useId();

  useEffect(() => {
    const before = lastValue.get(label);
    lastValue.set(label, value);
    if (before !== undefined && before !== value) {
      // Flash a fact for a moment when its value changes: a deliberate one-shot update.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setFlash(true);
      const t = setTimeout(() => setFlash(false), 1800);
      return () => clearTimeout(t);
    }
  }, [label, value]);

  return (
    <div className={`ou-fact ou-fact-${status ?? "set"}${flash ? " ou-flash" : ""}`}>
      <span className="ou-fact-label">{label}</span>
      <span className="ou-fact-value">{value}</span>
      {src && (
        <>
          <button
            type="button"
            className="ou-by"
            aria-expanded={open}
            aria-controls={id}
            onClick={() => setOpen((o) => !o)}
          >
            set by {src.by}
          </button>
          {open && (
            <q className="ou-quote" id={id}>
              {src.quote}
            </q>
          )}
        </>
      )}
    </div>
  );
}

const Fact = defineComponent({
  name: "Fact",
  props: specs.Fact.props,
  description: specs.Fact.description,
  component: ({ props }) => <FactView label={props.label} value={props.value} status={props.status} />,
});

const Facts = defineComponent({
  name: "Facts",
  props: specs.Facts.props,
  description: specs.Facts.description,
  component: ({ props, renderNode }) => <div className="ou-facts">{renderNode(props.children)}</div>,
});

const Meter = defineComponent({
  name: "Meter",
  props: specs.Meter.props,
  description: specs.Meter.description,
  component: ({ props }) => {
    const v = Math.max(0, Math.min(100, Math.round(props.value)));
    return (
      <div className="ou-meter">
        <div className="ou-meter-top">
          <span>{props.label}</span>
          <strong>{v}%</strong>
        </div>
        <div className="ou-meter-track">
          <div className="ou-meter-fill" style={{ width: `${v}%` }} />
        </div>
      </div>
    );
  },
});

const Clash = defineComponent({
  name: "Clash",
  props: specs.Clash.props,
  description: specs.Clash.description,
  component: ({ props }) => (
    <section className="ou-clash">
      <h3>{props.title}</h3>
      <p>{props.detail}</p>
      <ChoiceButtons choices={props.choices} prefix="Let's go with: " />
    </section>
  ),
});

const Ask = defineComponent({
  name: "Ask",
  props: specs.Ask.props,
  description: specs.Ask.description,
  component: ({ props }) => (
    <section className="ou-ask">
      <h3>{props.question}</h3>
      <ChoiceButtons choices={props.choices} prefix="" />
    </section>
  ),
});

const Option = defineComponent({
  name: "Option",
  props: specs.Option.props,
  description: specs.Option.description,
  component: ({ props }) => <OptionView {...props} />,
});

function OptionView(props: { name: string; detail?: string; price?: string; rating?: string; fit?: string; url?: string }) {
  const { plan } = usePlan();
  // Code-computed reasons win; the model's one-liner only shows when code had nothing to say.
  const hasWhy = (plan.options?.find((o) => o.name.trim().toLowerCase() === props.name.trim().toLowerCase())?.why ?? []).length > 0;
  return (
    <article className="ou-option">
      <div className="ou-option-head">
        <h4>
          {safeUrl(props.url) ? (
            <a href={safeUrl(props.url)} target="_blank" rel="noopener noreferrer">
              {props.name}
            </a>
          ) : (
            props.name
          )}
        </h4>
        {props.rating && <span className="ou-tag">{props.rating}</span>}
      </div>
      {props.detail && <p>{props.detail}</p>}
      <div className="ou-option-foot">
        {props.price && <span className="ou-price">{props.price}</span>}
        {props.fit && !hasWhy && <span className="ou-fit">{props.fit}</span>}
      </div>
      <OptionWhy name={props.name} />
      <ChoiceButtons choices={["Vote for this"]} message={() => `I vote for ${props.name}`} />
    </article>
  );
}

/** Why this place fits the group: computed in code from what people said, matched to the live result by name. */
function OptionWhy({ name }: { name: string }) {
  const { plan } = usePlan();
  const n = name.trim().toLowerCase();
  const why = plan.options?.find((o) => o.name.trim().toLowerCase() === n)?.why ?? [];
  if (why.length === 0) return null;
  return (
    <ul className="ou-why" aria-label="Why it fits">
      {why.map((w) => (
        <li key={w} className={/except|over|check/i.test(w) ? "ou-why-warn" : undefined}>
          {w}
        </li>
      ))}
    </ul>
  );
}

const Options = defineComponent({
  name: "Options",
  props: specs.Options.props,
  description: specs.Options.description,
  component: ({ props, renderNode }) => {
    return (
      <section className="ou-options">
        <div className="ou-section-head">
          <h3>{props.title}</h3>
          <span className="ou-source">
            Live results via Monid
          </span>
        </div>
        <div className="ou-options-list">{renderNode(props.children)}</div>
      </section>
    );
  },
});

const Note = defineComponent({
  name: "Note",
  props: specs.Note.props,
  description: specs.Note.description,
  component: ({ props }) => <p className={`ou-note ou-note-${props.tone ?? "info"}`}>{props.text}</p>,
});

const Tasks = defineComponent({
  name: "Tasks",
  props: specs.Tasks.props,
  description: specs.Tasks.description,
  component: function TasksView({ props }) {
    const { tasks, members, meId, toggleTask, locked } = usePlan();
    const byId = new Map(members.map((m) => [m.id, m]));
    if (tasks.length === 0) return null;
    return (
      <section className="ou-tasks">
        <h3>{props.title ?? "Who's doing what"}</h3>
        <ul>
          {tasks.map((t) => {
            const who = t.member_id ? byId.get(t.member_id) : undefined;
            const mine = t.member_id === meId;
            return (
              <li key={t.id} className={t.done ? "done" : undefined}>
                <label>
                  <input
                    type="checkbox"
                    checked={t.done}
                    disabled={locked}
                    onChange={(e) => toggleTask(t.id, e.target.checked)}
                  />
                  <span className="ou-task-text">{t.body}</span>
                </label>
                <span className="ou-who" style={{ "--who": who?.color ?? "#000" } as CSSProperties}>
                  {mine ? "You" : who?.name ?? "Anyone"}
                </span>
              </li>
            );
          })}
        </ul>
      </section>
    );
  },
});

const Split = defineComponent({
  name: "Split",
  props: specs.Split.props,
  description: specs.Split.description,
  component: function SplitView({ props }) {
    const { expenses, members, meId } = usePlan();
    if (expenses.length === 0) return null;
    const currency = expenses[0].currency;
    const name = (id: string) => (id === meId ? "You" : members.find((m) => m.id === id)?.name ?? "?");
    const bills = expenses.filter((e) => e.source !== "settle");
    const total = bills.reduce((s, e) => s + e.amount_minor, 0);
    const transfers = settle(balances(members, expenses));
    return (
      <section className="ou-split">
        <div className="ou-section-head">
          <h3>{props.title ?? "Bill split"}</h3>
          <span className="ou-total">{money(total, currency)} total</span>
        </div>
        <ul className="ou-expenses">
          {bills.map((e) => (
            <li key={e.id}>
              <span>{name(e.paid_by)} paid for {e.label}</span>
              <strong>{money(e.amount_minor, currency)}</strong>
            </li>
          ))}
        </ul>
        {transfers.length > 0 && (
          <ul className="ou-transfers">
            {transfers.map((t, i) => (
              <li key={i}>
                <span>
                  {name(t.from)} → {t.to === meId ? "you" : name(t.to)}
                </span>{" "}
                <strong>{money(t.amount, currency)}</strong>
              </li>
            ))}
          </ul>
        )}
      </section>
    );
  },
});

const TicketPreview = defineComponent({
  name: "TicketPreview",
  props: specs.TicketPreview.props,
  description: specs.TicketPreview.description,
  component: function TicketPreviewView() {
    const { plan, members, tasks, expenses, meId } = usePlan();
    const me = members.find((m) => m.id === meId);
    const mine = tasks.filter((t) => t.member_id === meId).map((t) => t.body);
    const currency = expenses[0]?.currency ?? plan.currency ?? "INR";
    const owe = expenses.length
      ? settle(balances(members, expenses)).filter((t) => t.from === meId).reduce((s, t) => s + t.amount, 0)
      : 0;
    return (
      <section className="ou-ticket" aria-label="Your ticket preview">
        <div className="ou-ticket-top">
          <span>Admit one</span>
          <span>{me?.name ?? "You"}</span>
        </div>
        <div className="ou-ticket-body">
          <strong>{plan.title}</strong>
          <span>{whenLabel(plan)}</span>
          <span>{plan.place ?? plan.area ?? "Place to be confirmed"}</span>
          <span className="ou-ticket-line">
            {mine.length ? `You: ${mine.slice(0, 2).join(", ")}` : "You: just show up"}
            {owe > 0 ? ` \u00b7 pay ${money(owe, currency)}` : ""}
          </span>
        </div>
        <p className="ou-ticket-note">This is what your ticket says once the host locks the plan.</p>
      </section>
    );
  },
});

const byName = { Board, Row, Headline, Facts, Fact, Meter, Clash, Ask, Options, Option, Note, Tasks, Split, TicketPreview };

export const library = createLibrary({
  root: "Board",
  components: ORDER.map((n) => byName[n]),
  componentGroups: GROUPS,
});
