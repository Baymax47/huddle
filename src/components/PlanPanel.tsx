"use client";

import { Renderer } from "@openuidev/react-lang";
import { useMemo } from "react";
import { PlanContext, type PlanContextValue } from "@/openui/context";
import { library } from "@/openui/library";
import { ReopenedBanner } from "@/components/Reopen";
import { NudgeCard, YourMove } from "@/components/YourMove";
import type { HuddleState } from "@/lib/types";

interface Props {
  state: HuddleState;
  memberId: string;
  isHost: boolean;
  planError: string | null;
  send: (text: string) => Promise<void>;
  toggleTask: (taskId: string, done: boolean) => Promise<void>;
  onReplan: () => void;
  onLock: () => void;
  onApprove: (approve: boolean) => void;
}

export default function PlanPanel({ state, memberId, isHost, planError, send, toggleTask, onReplan, onLock, onApprove }: Props) {
  const { huddle, members, tasks, expenses, monid } = state;
  const locked = huddle.stage !== "planning";

  const ctx: PlanContextValue = useMemo(
    () => ({ members, tasks, expenses, monid, plan: huddle.plan, meId: memberId, locked, send, toggleTask }),
    [members, tasks, expenses, monid, huddle.plan, memberId, locked, send, toggleTask],
  );

  const readiness = huddle.plan.readiness ?? 0;
  const approved = huddle.approved ?? [];
  const iApproved = approved.includes(memberId);
  const approvedCount = approved.filter((id) => members.some((m) => m.id === id)).length;

  return (
    <div className="plan">
      <div className="plan-bar">
        <span className={huddle.planning ? "plan-status plan-status-live" : "plan-status"} role="status">
          {huddle.planning ? "Reading the chat…" : huddle.plan_ui ? "Plan is up to date" : "Waiting for the chat"}
        </span>
        <div className="plan-actions">
          <button className="b-btn b-btn-sm" onClick={onReplan} disabled={huddle.planning || locked}>
            Update now
          </button>
          {huddle.plan.stage === "ready" && !locked && (
            <button
              className={iApproved ? "b-btn b-btn-sm b-btn-approved" : "b-btn b-btn-sm b-btn-approve"}
              onClick={() => onApprove(!iApproved)}
              aria-pressed={iApproved}
            >
              {iApproved ? `Approved \u2713 ${approvedCount}/${members.length}` : `Approve ${approvedCount}/${members.length}`}
            </button>
          )}
          {isHost && (
            <button
              className={readiness >= 70 ? "b-btn b-btn-sm b-btn-primary b-btn-ready" : "b-btn b-btn-sm b-btn-primary"}
              onClick={onLock}
              disabled={locked}
            >
              Lock plan
            </button>
          )}
        </div>
      </div>

      {(planError || huddle.plan_error) && (
        <p className="plan-warn" role="alert">{planError ?? huddle.plan_error}</p>
      )}

      {!locked && <ReopenedBanner state={state} memberId={memberId} />}
      {!locked && <YourMove state={state} memberId={memberId} />}
      {!locked && isHost && <NudgeCard state={state} send={send} />}

      <PlanContext.Provider value={ctx}>
        {huddle.plan_ui ? (
          <div className={huddle.planning ? "plan-canvas plan-canvas-updating" : "plan-canvas"}>
            <Renderer response={huddle.plan_ui} library={library} isStreaming={false} />
          </div>
        ) : (
          <div className="b-card plan-empty">
            <p className="plan-empty-lead">Nothing decided yet.</p>
            <p>
              Talk it out in the chat. When, where, budget and everyone&rsquo;s tasks appear here a few seconds after
              the chat goes quiet.
            </p>
          </div>
        )}
      </PlanContext.Provider>
    </div>
  );
}
