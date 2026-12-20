"use client";

import { useEffect, useState } from "react";
import { alertState, turnOffAlerts, turnOnAlerts, type AlertState } from "@/lib/alerts";

function useAlerts(huddleId: string, memberId: string) {
  const [state, setState] = useState<AlertState | "loading">("loading");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    alertState(huddleId).then((s) => live && setState(s));
    return () => {
      live = false;
    };
  }, [huddleId]);
  async function toggle() {
    setBusy(true);
    setError(null);
    try {
      if (state === "on") {
        await turnOffAlerts(huddleId, memberId);
        setState("off");
      } else {
        await turnOnAlerts(huddleId, memberId);
        setState("on");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't change alerts.");
      setState(await alertState(huddleId));
    } finally {
      setBusy(false);
    }
  }
  return { state, busy, error, toggle };
}

const Bell = ({ on }: { on: boolean }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="square">
    <path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z" fill={on ? "currentColor" : "none"} />
    <path d="M10 21h4" />
    {!on && <path d="M3 3l18 18" />}
  </svg>
);

/** Small bell for the room header. */
export function AlertsBell({ huddleId, memberId }: { huddleId: string; memberId: string }) {
  const { state, busy, toggle } = useAlerts(huddleId, memberId);
  if (state === "loading" || state === "unsupported" || state === "ios-install") return null;
  const on = state === "on";
  return (
    <button
      className={on ? "icon-btn alerts-bell is-on" : "icon-btn alerts-bell"}
      onClick={toggle}
      disabled={busy || state === "denied"}
      aria-pressed={on}
      aria-label={on ? "Alerts on. Turn off plan alerts" : "Turn on plan alerts"}
      title={state === "denied" ? "Notifications are blocked in your browser settings" : on ? "Alerts on" : "Get alerts if the plan changes"}
    >
      <Bell on={on} />
    </button>
  );
}

/** Card version with the explanation, for the tickets page and the reopened banner. */
export function AlertsCard({ huddleId, memberId, compact = false }: { huddleId: string; memberId: string; compact?: boolean }) {
  const { state, busy, error, toggle } = useAlerts(huddleId, memberId);
  if (state === "loading" || state === "unsupported") return null;
  return (
    <div className={compact ? "alerts-card alerts-compact" : "alerts-card"}>
      <div className="alerts-icon" aria-hidden="true">
        <Bell on={state === "on"} />
      </div>
      <div className="alerts-copy">
        {state === "on" ? (
          <>
            <b>Alerts are on.</b>
            <span>You&rsquo;ll get a notification if anyone reopens or changes this plan.</span>
          </>
        ) : state === "ios-install" ? (
          <>
            <b>Get alerts on iPhone</b>
            <span>
              Tap Share, then <b>Add to Home Screen</b>. Open Huddle from there and turn alerts on. (iPhones only allow
              alerts for home-screen apps.)
            </span>
          </>
        ) : state === "denied" ? (
          <>
            <b>Alerts are blocked</b>
            <span>Allow notifications for this site in your browser settings to hear about changes.</span>
          </>
        ) : (
          <>
            <b>Plans change.</b>
            <span>Get a notification if anyone reopens this plan or it locks again with changes.</span>
          </>
        )}
        {error && (
          <span className="alerts-error" role="alert">
            {error}
          </span>
        )}
      </div>
      {(state === "off" || state === "on") && (
        <button className={state === "on" ? "b-btn b-btn-sm" : "b-btn b-btn-sm b-btn-primary"} onClick={toggle} disabled={busy}>
          {busy ? "\u2026" : state === "on" ? "Turn off" : "Turn on alerts"}
        </button>
      )}
    </div>
  );
}
