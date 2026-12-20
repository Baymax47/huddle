"use client";

import { useState, type FormEvent } from "react";
import { balances, money, settle } from "@/lib/split";
import type { HuddleState } from "@/lib/types";

interface Props {
  state: HuddleState;
  memberId: string;
  onChanged: () => void;
  onClose: () => void;
}

/** After the plan locks: add the real bills, see who owes whom, and mark paybacks as done. */
export default function SettleUp({ state, memberId, onChanged, onClose }: Props) {
  const { huddle, members, expenses } = state;
  const currency = expenses[0]?.currency ?? huddle.plan.currency ?? "INR";
  const name = (id: string) => (id === memberId ? "You" : members.find((m) => m.id === id)?.name ?? "someone");
  // "you" mid-sentence, "You" at the start.
  const obj = (id: string) => (id === memberId ? "you" : name(id));
  const transfers = expenses.length ? settle(balances(members, expenses)) : [];
  const bills = expenses.filter((e) => e.source !== "settle");
  const paidBack = expenses.filter((e) => e.source === "settle");

  const [open, setOpen] = useState(bills.length === 0);
  const [label, setLabel] = useState("");
  const [amount, setAmount] = useState("");
  const [paidBy, setPaidBy] = useState(memberId);
  const [among, setAmong] = useState<string[]>(members.map((m) => m.id));
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function post(body: Record<string, unknown>, key: string) {
    setBusy(key);
    setError(null);
    try {
      const res = await fetch(`/api/huddle/${huddle.id}/expense`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memberId, ...body }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "That didn't save. Try again.");
      onChanged();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn't save. Try again.");
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function addBill(e: FormEvent) {
    e.preventDefault();
    const ok = await post({ paidBy, amount: Number(amount), label: label.trim() || "Bill", splitBetween: among }, "add");
    if (ok) {
      setLabel("");
      setAmount("");
      setAmong(members.map((m) => m.id));
      setOpen(false);
    }
  }

  const share = among.length && Number(amount) > 0 ? money(Math.round((Number(amount) * 100) / among.length), currency) : null;

  return (
    <section className="settle" aria-labelledby="settle-title">
      <div className="settle-top">
        <h2 id="settle-title" tabIndex={-1}>
          Split the bill
        </h2>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close bill split">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 5l14 14M19 5L5 19" stroke="currentColor" strokeWidth="3.5" strokeLinecap="square" />
          </svg>
        </button>
      </div>

      <div className="settle-grid">
        <div>
          <h3>Who pays whom</h3>
          {transfers.length > 0 ? (
            <ul className="settle-list">
              {transfers.map((t) => {
                const mine = t.from === memberId || t.to === memberId;
                const key = `${t.from}-${t.to}`;
                return (
                  <li key={key} className={t.from === memberId ? "settle-mine" : undefined}>
                    <span>
                      {name(t.from)} {t.from === memberId ? "pay" : "pays"} {obj(t.to)}{" "}
                      <strong>{money(t.amount, currency)}</strong>
                    </span>
                    {mine && (
                      <button
                        className="b-btn b-btn-sm"
                        disabled={busy !== null}
                        onClick={() => post({ settle: { from: t.from, to: t.to, amount: t.amount } }, key)}
                      >
                        {busy === key ? "Saving\u2026" : "Mark paid"}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : bills.length > 0 ? (
            <p className="settle-even">All square. Nobody owes anybody.</p>
          ) : (
            <p className="settle-lede">Nothing yet. Add the first bill and this fills in.</p>
          )}

          {(bills.length > 0 || paidBack.length > 0) && (
            <>
              <h3 style={{ marginTop: 20 }}>Bills</h3>
              <ul className="settle-bills">
                {bills.map((b) => (
                  <li key={b.id}>
                    <span>
                      {name(b.paid_by)} paid for {b.label}
                      {b.source === "manual" && (
                        <>
                          {" "}
                          <button
                            className="settle-link"
                            onClick={() => post({ removeId: b.id }, b.id)}
                            disabled={busy !== null}
                            aria-label={`Remove ${b.label}`}
                          >
                            Remove
                          </button>
                        </>
                      )}
                    </span>
                    <strong>{money(b.amount_minor, currency)}</strong>
                  </li>
                ))}
                {paidBack.map((b) => (
                  <li key={b.id} className="settle-payback">
                    <span>
                      {name(b.paid_by)} paid back {obj(b.split_between[0])}{" "}
                      <button className="settle-link" onClick={() => post({ removeId: b.id }, b.id)} disabled={busy !== null}>
                        Undo
                      </button>
                    </span>
                    <strong>{money(b.amount_minor, currency)}</strong>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>

        <div>
          <h3>Add a bill</h3>
          {open ? (
            <form className="settle-form" onSubmit={addBill}>
              <div className="settle-row">
                <label className="field">
                  <span>What was it for</span>
                  <input
                    className="b-input"
                    type="text"
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                    placeholder="Dinner at Moai"
                    maxLength={60}
                  />
                </label>
                <label className="field">
                  <span>Amount ({currency})</span>
                  <input
                    className="b-input"
                    type="number"
                    inputMode="decimal"
                    min="1"
                    step="0.01"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="2400"
                    required
                  />
                </label>
              </div>
              <label className="field">
                <span>Who paid</span>
                <select className="b-input" value={paidBy} onChange={(e) => setPaidBy(e.target.value)}>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.id === memberId ? `You (${m.name})` : m.name}
                    </option>
                  ))}
                </select>
              </label>
              <fieldset className="settle-who">
                <legend className="label">Split between{share ? ` \u00b7 ${share} each` : ""}</legend>
                {members.map((m) => (
                  <label key={m.id}>
                    <input
                      type="checkbox"
                      checked={among.includes(m.id)}
                      onChange={(e) =>
                        setAmong((prev) => (e.target.checked ? [...prev, m.id] : prev.filter((x) => x !== m.id)))
                      }
                    />
                    {m.id === memberId ? "You" : m.name}
                  </label>
                ))}
              </fieldset>
              {error && (
                <p className="error" role="alert">
                  {error}
                </p>
              )}
              <div className="settle-actions">
                <button className="b-btn b-btn-primary" disabled={busy !== null || !(Number(amount) > 0) || among.length === 0}>
                  {busy === "add" ? "Adding\u2026" : "Add & split"}
                </button>
                {bills.length > 0 && (
                  <button type="button" className="b-btn" onClick={() => setOpen(false)}>
                    Cancel
                  </button>
                )}
              </div>
            </form>
          ) : (
            <div className="settle-add">
              <p>Paid for drinks, tickets or the ride home? Add it and the payments above update for everyone.</p>
              {error && (
                <p className="error" role="alert">
                  {error}
                </p>
              )}
              <button className="b-btn" onClick={() => setOpen(true)}>
                + Add another bill
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
