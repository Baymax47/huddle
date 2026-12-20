"use client";

import { useState } from "react";
import { copyText, inviteUrl } from "@/components/Invite";
import { myMoves, nudgeTargets } from "@/lib/rules";
import type { HuddleState } from "@/lib/types";

const ICON: Record<string, string> = {
  todo: "\u2610",
  money: "\u20b9",
  answer: "?",
  approve: "\u2713",
  clash: "!",
  done: "\u2605",
};

/** Same plan, a different screen per person: what's waiting on you, and on everyone else. */
export function YourMove({ state, memberId }: { state: HuddleState; memberId: string }) {
  const { huddle, members, tasks, expenses, messages } = state;
  const { mine, waiting } = myMoves({
    meId: memberId,
    plan: huddle.plan,
    members,
    tasks,
    expenses,
    messages,
    approved: huddle.approved ?? [],
  });
  const done = mine.length === 1 && mine[0].tone === "done";
  return (
    <section className={done ? "move move-done" : "move"} aria-labelledby="move-title">
      <h2 id="move-title">{done ? "You\u2019re all set" : "Your move"}</h2>
      <ul className="move-list">
        {mine.map((m, i) => (
          <li key={i} className={`move-${m.tone}`}>
            <span className="move-icon" aria-hidden="true">
              {ICON[m.tone]}
            </span>
            <span>{m.text}</span>
          </li>
        ))}
      </ul>
      {waiting.length > 0 && (
        <p className="move-waiting">
          <span className="label">Waiting on</span>{" "}
          {waiting.map((w, i) => (
            <span key={w.name}>
              <b>{w.name}</b> {w.what}
              {i < waiting.length - 1 ? " \u00b7 " : ""}
            </span>
          ))}
        </p>
      )}
    </section>
  );
}

/** Host only: a ready-to-send nudge for each person who hasn't replied. */
export function NudgeCard({
  state,
  send,
}: {
  state: HuddleState;
  send: (text: string) => Promise<void>;
}) {
  const { huddle, members, messages } = state;
  const targets = nudgeTargets(huddle.plan, members, messages, huddle.host_id);
  const [sent, setSent] = useState<Record<string, string>>({});
  if (targets.length === 0) return null;
  const link = inviteUrl(huddle.id);

  return (
    <section className="nudge" aria-labelledby="nudge-title">
      <h2 id="nudge-title">
        {targets.length === 1 ? `${targets[0].member.name} hasn\u2019t replied` : `${targets.length} people haven\u2019t replied`}
      </h2>
      <ul className="nudge-list">
        {targets.map(({ member, text }) => {
          const full = `${text} ${link}`;
          return (
            <li key={member.id}>
              <p className="nudge-text">&ldquo;{text}&rdquo;</p>
              <div className="nudge-actions">
                <a
                  className="b-btn b-btn-sm nudge-wa"
                  href={`https://wa.me/?text=${encodeURIComponent(full)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Nudge on WhatsApp
                </a>
                <button
                  className="b-btn b-btn-sm"
                  onClick={async () => {
                    await copyText(full);
                    setSent((s) => ({ ...s, [member.id]: "Copied" }));
                  }}
                >
                  {sent[member.id] ?? "Copy nudge"}
                </button>
                <button
                  className="b-btn b-btn-sm"
                  disabled={sent[member.id] === "Posted"}
                  onClick={async () => {
                    await send(`@${member.name} ${text}`);
                    setSent((s) => ({ ...s, [member.id]: "Posted" }));
                  }}
                >
                  {sent[member.id] === "Posted" ? "Posted in chat" : "Post in chat"}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
