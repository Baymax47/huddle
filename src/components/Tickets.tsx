"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { InviteSheet } from "@/components/Invite";
import { AlertsCard } from "@/components/Alerts";
import { ReopenCard, WhatChanged } from "@/components/Reopen";
import SettleUp from "@/components/SettleUp";
import SiteNav from "@/components/SiteNav";
import { whenLabel } from "@/lib/format";
import { balances, money, settle } from "@/lib/split";
import type { HuddleState } from "@/lib/types";

interface Props {
  state: HuddleState;
  memberId: string;
  onChanged: () => void;
}

export default function Tickets({ state, memberId, onChanged }: Props) {
  const { huddle, members, tasks, expenses } = state;
  const plan = huddle.plan;
  const [loaded, setLoaded] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const closeShare = useCallback(() => setShareOpen(false), []);
  const ticketUrl = `/api/huddle/${huddle.id}/ticket/${memberId}?v=${encodeURIComponent(huddle.updated_at)}`;

  const myTasks = tasks.filter((t) => t.member_id === memberId);
  const name = (id: string) => members.find((m) => m.id === id)?.name ?? "someone";
  const currency = expenses[0]?.currency ?? plan.currency ?? "INR";
  const transfers = expenses.length ? settle(balances(members, expenses)) : [];
  const myMoney = [
    ...transfers.filter((t) => t.from === memberId).map((t) => `Pay ${name(t.to)} ${money(t.amount, currency)}`),
    ...transfers.filter((t) => t.to === memberId).map((t) => `${name(t.from)} pays you ${money(t.amount, currency)}`),
  ];
  const [splitOpen, setSplitOpen] = useState(false);
  const splitRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (splitOpen) splitRef.current?.querySelector<HTMLElement>("h2")?.focus();
  }, [splitOpen]);
  const iOwe = transfers.filter((t) => t.from === memberId).reduce((s, t) => s + t.amount, 0);
  const owedToMe = transfers.filter((t) => t.to === memberId).reduce((s, t) => s + t.amount, 0);
  const billCount = expenses.filter((e) => e.source !== "settle").length;
  const where = [plan.place || plan.area, plan.place ? plan.area : null].filter(Boolean).join(", ");

  return (
    <>
    <SiteNav>
      <span className="tickets-stamp">
        <i aria-hidden="true" />
        {huddle.version && huddle.version > 1 ? `Locked \u00b7 v${huddle.version}` : "Plan locked"}
      </span>
    </SiteNav>
    <main className="tickets">
      <header className="tickets-head">
        <p className="label" style={{ margin: "0 0 12px" }}>
          The chat is gone. The plan stays.
        </p>
        <h1>{huddle.title}</h1>
      </header>

      <WhatChanged state={state} />

      <div className="tickets-body">
        <figure className="ticket-preview">
          {!loaded && <span className="ticket-loading">Printing your ticket…</span>}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={ticketUrl}
            alt={`Your ticket for ${huddle.title}`}
            width={1080}
            height={1600}
            onLoad={() => setLoaded(true)}
            style={{ opacity: loaded ? 1 : 0 }}
          />
        </figure>

        <div className="tickets-actions">
          <a className="b-btn b-btn-primary b-btn-lg" href={`${ticketUrl}&download=1`} download>
            Download my ticket
          </a>
          {plan.date ? (
            <a className="b-btn b-btn-lg" href={`/api/huddle/${huddle.id}/ics?member=${memberId}`}>
              Add to calendar
            </a>
          ) : null}
          <button className="b-btn b-btn-lg" onClick={() => setShareOpen(true)}>
            Send everyone their ticket
          </button>

          <div className="t-summary">
            <div>
              <span className="label">When</span>
              <b>{whenLabel(plan)}</b>
            </div>
            <div>
              <span className="label">Where</span>
              <b>{where || "To be confirmed"}</b>
            </div>
            <div>
              <span className="label">Your tasks</span>
              {myTasks.length ? (
                <ul>
                  {myTasks.map((t) => (
                    <li key={t.id}>{t.body}</li>
                  ))}
                </ul>
              ) : (
                <b>Nothing. Just show up.</b>
              )}
            </div>
            {myMoney.length > 0 && (
              <div className="t-money">
                <span className="label">Money</span>
                {myMoney.map((m) => (
                  <b key={m}>{m}</b>
                ))}
              </div>
            )}
            <div>
              <span className="label">Who&rsquo;s in</span>
              <div className="t-crew">
                {members.map((m) => (
                  <span key={m.id} style={{ "--who": m.color } as CSSProperties}>
                    {m.id === memberId ? "You" : m.name}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {!plan.date && <p className="tickets-note">No date was set, so there&rsquo;s no calendar invite.</p>}
          <AlertsCard huddleId={huddle.id} memberId={memberId} />
        </div>
      </div>

      {splitOpen ? (
        <div ref={splitRef}>
          <SettleUp state={state} memberId={memberId} onChanged={onChanged} onClose={() => setSplitOpen(false)} />
        </div>
      ) : (
        <section className="party" aria-labelledby="party-title">
          <h2 id="party-title">Done with the party?</h2>
          <p>Add what everyone paid for. Huddle works out the fewest payments to square up, and everyone&rsquo;s ticket updates.</p>
          {billCount > 0 && (
            <div className="party-status">
              <span>
                {billCount} {billCount === 1 ? "bill" : "bills"} added
              </span>
              {iOwe > 0 && <span>You owe {money(iOwe, currency)}</span>}
              {owedToMe > 0 && <span>You&rsquo;re owed {money(owedToMe, currency)}</span>}
              {iOwe === 0 && owedToMe === 0 && <span>You&rsquo;re all square</span>}
            </div>
          )}
          <button className="b-btn b-btn-lg" onClick={() => setSplitOpen(true)}>
            Split the bill
          </button>
        </section>
      )}

      <ReopenCard huddleId={huddle.id} memberId={memberId} onReopened={onChanged} />

      {shareOpen && (
        <InviteSheet
          huddleId={huddle.id}
          title={huddle.title}
          onClose={closeShare}
          heading="Send the tickets"
          lede="Everyone who was in the huddle opens this link on their phone and gets their own ticket."
        />
      )}
    </main>
    </>
  );
}
