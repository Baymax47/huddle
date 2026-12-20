"use client";

import { useState } from "react";
import { AlertsCard } from "@/components/Alerts";
import { inviteUrl } from "@/components/Invite";
import type { HuddleState } from "@/lib/types";

const REASONS = ["Time changed", "Place changed", "Someone can\u2019t make it", "Budget changed", "Adding someone"];

/** On the tickets page: anyone can reopen the locked plan, with a reason everyone sees. */
export function ReopenCard({ huddleId, memberId, onReopened }: { huddleId: string; memberId: string; onReopened: () => void }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function reopen() {
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/huddle/${huddleId}/reopen`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ memberId, reason }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "Couldn't reopen the plan.");
      setBusy(false);
      return;
    }
    try {
      sessionStorage.setItem(`huddle:${huddleId}:reopener`, "1");
    } catch {
      /* ignore */
    }
    onReopened();
  }

  return (
    <section className="reopen" aria-labelledby="reopen-title">
      <div className="reopen-head">
        <h2 id="reopen-title">Something changed?</h2>
        <p>Reopen the plan. The chat comes back, everyone gets an alert, and the plan locks again once everyone approves.</p>
      </div>
      {!open ? (
        <button className="b-btn b-btn-lg reopen-cta" onClick={() => setOpen(true)}>
          Reopen the plan
        </button>
      ) : (
        <form
          className="reopen-form"
          onSubmit={(e) => {
            e.preventDefault();
            void reopen();
          }}
        >
          <label className="field">
            <span>What changed? Everyone will see this.</span>
            <input
              className="b-input"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Sam can't make 9 pm, can we do 10?"
              maxLength={140}
              required
              minLength={3}
              autoFocus
            />
          </label>
          <div className="chips" role="group" aria-label="Quick reasons">
            {REASONS.map((r) => (
              <button type="button" key={r} className="chip" aria-pressed={reason === r} onClick={() => setReason(r)}>
                {r}
              </button>
            ))}
          </div>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <div className="reopen-actions">
            <button className="b-btn b-btn-lg b-btn-burn" disabled={busy || reason.trim().length < 3}>
              {busy ? "Reopening\u2026" : "Reopen and tell everyone"}
            </button>
            <button type="button" className="b-link" onClick={() => setOpen(false)}>
              Cancel
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

/** In the room while a reopened plan is being changed: who reopened it, why, and what the locked plan was. */
export function ReopenedBanner({ state, memberId }: { state: HuddleState; memberId: string }) {
  const { huddle } = state;
  const r = huddle.reopened;
  if (!r) return null;
  const mine = r.by === memberId;
  const was = huddle.locked_plan;
  const wasLine = was ? [was.when, was.where, was.budget].filter(Boolean).join(" \u00b7 ") : "";
  const text = `Heads up: ${mine ? "I" : r.name} reopened \u201c${huddle.title}\u201d. ${r.reason}. Check what's changing and approve again: ${inviteUrl(huddle.id)}`;

  return (
    <section className="reopened" aria-label="Plan reopened">
      <p className="reopened-kicker label">Reopened &middot; version {huddle.version ?? 2}</p>
      <p className="reopened-who">
        <b>{mine ? "You" : r.name}</b> reopened the plan: <q>{r.reason}</q>
      </p>
      {wasLine && (
        <p className="reopened-was">
          <span className="label">Locked plan was</span> {wasLine}
        </p>
      )}
      <p className="reopened-how">Talk it through below. It locks again when everyone approves, and everyone gets the updated ticket.</p>
      <div className="reopened-actions">
        <a
          className={mine ? "b-btn b-btn-sm b-btn-primary" : "b-btn b-btn-sm"}
          href={`https://wa.me/?text=${encodeURIComponent(text)}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          {mine ? "Tell the group on WhatsApp" : "Share in the WhatsApp group"}
        </a>
      </div>
      <AlertsCard huddleId={huddle.id} memberId={memberId} compact />
    </section>
  );
}

/** On the tickets page after a re-lock: exactly what changed from the last version. */
export function WhatChanged({ state }: { state: HuddleState }) {
  const { huddle } = state;
  if (!huddle.version || huddle.version < 2 || !huddle.changes) return null;
  return (
    <section className="changed" aria-labelledby="changed-title">
      <h2 id="changed-title">
        Updated plan <span className="label">version {huddle.version}</span>
      </h2>
      {huddle.changes.length ? (
        <ul>
          {huddle.changes.map((c) => (
            <li key={c.label}>
              <span className="label">{c.label}</span>
              <s>{c.from}</s>
              <b>{c.to}</b>
            </li>
          ))}
        </ul>
      ) : (
        <p>Nothing in the plan changed. Your ticket is the same.</p>
      )}
    </section>
  );
}
