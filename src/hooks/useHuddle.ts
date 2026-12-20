"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { HuddleState, Message } from "@/lib/types";

const POLL_MS = 2000;
const QUIET_MS = 3500; // replan once the chat has been quiet this long

function merge(prev: HuddleState | null, next: HuddleState): HuddleState {
  const existing = prev?.messages ?? [];
  const seen = new Set(existing.map((m) => m.id));
  const added = next.messages.filter((m) => !seen.has(m.id));
  return { ...next, messages: [...existing, ...added].sort((a, b) => a.id - b.id) };
}

/** Live huddle state via polling, plus the "replan when the chat goes quiet" trigger. */
export function useHuddle(huddleId: string, memberId: string | null) {
  const [state, setState] = useState<HuddleState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [planError, setPlanError] = useState<string | null>(null);
  const lastId = useRef(0);
  const inFlight = useRef(false);
  const planning = useRef(false);
  const latestSeen = useRef({ id: 0, at: 0 });
  const lastPlanAttempt = useRef(0);

  const requestPlan = useCallback(
    async (force = false) => {
      if (!memberId || planning.current) return;
      planning.current = true;
      lastPlanAttempt.current = Date.now();
      try {
        const res = await fetch(`/api/huddle/${huddleId}/plan`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ memberId, force }),
        });
        const data = await res.json().catch(() => ({}));
        setPlanError(res.ok ? null : data.error ?? "Couldn't update the plan.");
      } catch {
        setPlanError("Couldn't reach the planner.");
      } finally {
        planning.current = false;
      }
    },
    [huddleId, memberId],
  );

  const refresh = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      const res = await fetch(`/api/huddle/${huddleId}?after=${lastId.current}`, { cache: "no-store" });
      const data = (await res.json()) as HuddleState & { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Couldn't load this huddle.");
        return;
      }
      setError(null);
      setState((prev) => merge(prev, data));
      const msgs: Message[] = data.messages;
      if (msgs.length) lastId.current = Math.max(lastId.current, msgs[msgs.length - 1].id);

      // Only real chat messages should wake the planner; "X joined" lines don't.
      const chatIds = msgs.filter((m) => m.kind !== "system").map((m) => m.id);
      if (chatIds.length) {
        const top = Math.max(...chatIds);
        if (top > latestSeen.current.id) latestSeen.current = { id: top, at: Date.now() };
      }
      const newest = latestSeen.current.id;
      const h = data.huddle;
      const quiet = Date.now() - latestSeen.current.at > QUIET_MS;
      const backoff = Date.now() - lastPlanAttempt.current > 6000;
      if (h.stage === "planning" && !h.planning && newest > h.planned_through && quiet && backoff) {
        void requestPlan();
      }
    } catch {
      setError("Connection lost. Retrying…");
    } finally {
      inFlight.current = false;
    }
  }, [huddleId, requestPlan]);

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => {
      if (!document.hidden) void refresh();
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [refresh]);

  // Show your own message at once. lastId isn't bumped, so others' messages sent just before still arrive.
  const addMessage = useCallback((message: Message) => {
    setState((prev) => (prev ? merge(prev, { ...prev, messages: [message] }) : prev));
    if (message.kind !== "system" && message.id > latestSeen.current.id) {
      latestSeen.current = { id: message.id, at: Date.now() };
    }
  }, []);

  return { state, error, planError, refresh, addMessage, requestPlan };
}
