"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { AlertsBell } from "@/components/Alerts";
import Chat from "@/components/Chat";
import { InviteSheet } from "@/components/Invite";
import PlanPanel from "@/components/PlanPanel";
import { Logo } from "@/components/SiteNav";
import Tickets from "@/components/Tickets";
import { useHuddle } from "@/hooks/useHuddle";
import { clearMemberId } from "@/lib/session";

interface Props {
  huddleId: string;
  memberId: string;
  onLeft: () => void;
}

const BURN_MS = 2600;

export default function Room({ huddleId, memberId, onLeft }: Props) {
  const { state, error, planError, addMessage, refresh, requestPlan } = useHuddle(huddleId, memberId);
  const [view, setView] = useState<"plan" | "chat">("plan");
  const [inviteOpen, setInviteOpen] = useState(false);
  // Stable, so the sheet doesn't re-run its focus effect on every 2s poll.
  const closeInvite = useCallback(() => setInviteOpen(false), []);
  const [phase, setPhase] = useState<"live" | "burning" | "done">("live");
  const [actionError, setActionError] = useState<string | null>(null);
  const burnKey = `huddle:${huddleId}:burned`;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stage = state?.huddle.stage;
  useEffect(() => {
    if (!stage) return;
    if (stage === "planning") {
      // Follow the server's stage (planning / locked) as it arrives.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPhase("live");
      // A reopened plan burns again when it re-locks.
      try {
        sessionStorage.removeItem(burnKey);
      } catch {
        /* ignore */
      }
      return;
    }
    let seen = false;
    try {
      seen = sessionStorage.getItem(burnKey) === "1";
    } catch {
      /* ignore */
    }
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (seen || reduced) {
      setPhase("done");
      return;
    }
    setPhase((p) => (p === "live" ? "burning" : p));
    setView("chat");
    timer.current = setTimeout(() => {
      try {
        sessionStorage.setItem(burnKey, "1");
      } catch {
        /* ignore */
      }
      setPhase("done");
    }, BURN_MS);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [stage, burnKey]);

  const send = useCallback(
    async (text: string) => {
      const res = await fetch(`/api/huddle/${huddleId}/message`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memberId, body: text }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      addMessage(data.message);
    },
    [huddleId, memberId, addMessage],
  );

  const toggleTask = useCallback(
    async (taskId: string, done: boolean) => {
      await fetch(`/api/huddle/${huddleId}/task`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memberId, taskId, done }),
      });
      void refresh();
    },
    [huddleId, memberId, refresh],
  );

  async function approve(yes: boolean) {
    setActionError(null);
    const res = await fetch(`/api/huddle/${huddleId}/approve`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ memberId, approve: yes }),
    });
    if (!res.ok) setActionError((await res.json()).error ?? "Couldn't save your approval.");
    void refresh();
  }

  async function setLocked(unlock: boolean) {
    setActionError(null);
    try {
      sessionStorage.removeItem(burnKey);
    } catch {
      /* ignore */
    }
    const res = await fetch(`/api/huddle/${huddleId}/lock`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ memberId, unlock }),
    });
    if (!res.ok) setActionError((await res.json()).error ?? "Couldn't change the plan.");
    void refresh();
  }

  if (!state) return <main className="loading">{error ?? "Opening huddle…"}</main>;

  const { huddle, members, messages } = state;
  const me = members.find((m) => m.id === memberId);
  const isHost = huddle.host_id === memberId;

  if (!me) {
    return (
      <main className="home">
        <h1 className="home-title">You&rsquo;re not in this huddle on this device.</h1>
        <button
          className="b-btn b-btn-primary b-btn-lg"
          onClick={() => {
            clearMemberId(huddleId);
            onLeft();
          }}
        >
          Join the huddle
        </button>
      </main>
    );
  }

  if (phase === "done") {
    return <Tickets state={state} memberId={memberId} onChanged={() => void refresh()} />;
  }

  const locked = huddle.stage !== "planning";

  return (
    <div className={phase === "burning" ? "room room-burning" : "room"} data-view={view}>
      <header className="room-head">
        <Link href="/" className="l-logo room-logo" aria-label="Huddle home">
          <Logo />
          Huddle
        </Link>
        <ul className="room-people" aria-label="Who's in">
          {members.map((m) => (
            <li key={m.id} style={{ "--who": m.color } as CSSProperties} title={m.name}>
              {m.name.slice(0, 1).toUpperCase()}
            </li>
          ))}
        </ul>
        <AlertsBell huddleId={huddleId} memberId={memberId} />
        <button className="b-btn b-btn-sm b-btn-primary" onClick={() => setInviteOpen(true)} disabled={locked}>
          Invite
        </button>
      </header>

      <main className="room-body">
        <h1 className="sr-only">{huddle.title}</h1>
        <section className="room-chat" aria-label="Chat">
          <Chat
            huddleId={huddleId}
            title={huddle.title}
            memberId={memberId}
            members={members}
            messages={messages}
            locked={locked}
            burning={phase === "burning"}
            onSent={addMessage}
          />
        </section>
        <section className="room-plan" aria-label="Plan">
          <PlanPanel
            state={state}
            memberId={memberId}
            isHost={isHost}
            planError={planError ?? actionError}
            send={send}
            toggleTask={toggleTask}
            onReplan={() => requestPlan(true)}
            onLock={() => setLocked(false)}
            onApprove={approve}
          />
        </section>
      </main>

      <nav className="room-switch" aria-label="Switch view">
        <button aria-pressed={view === "plan"} onClick={() => setView("plan")}>Plan</button>
        <button aria-pressed={view === "chat"} onClick={() => setView("chat")}>
          Chat
        </button>
      </nav>

      {inviteOpen && <InviteSheet huddleId={huddleId} title={huddle.title} onClose={closeInvite} />}

      {phase === "burning" && (
        <div className="burn-stamp" aria-live="assertive">
          Plan locked. Burning the chat.
        </div>
      )}
      {error && <p className="toast" role="status">{error}</p>}
    </div>
  );
}
