"use client";

import { useEffect, useState, type FormEvent } from "react";
import SiteNav from "@/components/SiteNav";
import { setMemberId } from "@/lib/session";

interface Props {
  huddleId: string;
  onJoined: (memberId: string) => void;
}

export default function JoinForm({ huddleId, onJoined }: Props) {
  const [title, setTitle] = useState<string | null>(null);
  const [names, setNames] = useState<string[]>([]);
  const [unclaimed, setUnclaimed] = useState<string[]>([]);
  const [locked, setLocked] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/huddle/${huddleId}`, { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        setTitle(data.huddle.title);
        setLocked(data.huddle.stage !== "planning");
        setNames(data.members.map((m: { name: string }) => m.name));
        setUnclaimed(data.members.filter((m: { claimed?: boolean }) => m.claimed === false).map((m: { name: string }) => m.name));
      })
      .catch((err) => setError(err.message || "Couldn't open this huddle."));
  }, [huddleId]);

  async function join(e?: FormEvent, as?: string) {
    e?.preventDefault();
    const who = as ?? name;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/huddle/${huddleId}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: who }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Couldn't join. Try again.");
      setMemberId(huddleId, data.memberId);
      onJoined(data.memberId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't join. Try again.");
      setBusy(false);
    }
  }

  return (
    <>
    <SiteNav />
    <main className="home">
      <p className="home-kicker">You&rsquo;re invited to</p>
      <h1 className="home-title">{title ?? "a huddle"}</h1>
      {names.length > 0 && (
        <p className="home-lede">
          {names.join(", ")} {names.length === 1 ? "is" : "are"} already in.
        </p>
      )}
      {locked ? (
        <p className="error">This plan is already locked. Ask the host for your ticket link.</p>
      ) : (
        <form className="b-card home-form" onSubmit={join}>
          {unclaimed.length > 0 && (
            <div className="claim">
              <p className="claim-lead">Already in the chat? Tap your name and your messages come with you.</p>
              <div className="chips">
                {unclaimed.map((n) => (
                  <button key={n} type="button" className="chip" disabled={busy} onClick={() => join(undefined, n)}>
                    I&rsquo;m {n}
                  </button>
                ))}
              </div>
              <p className="claim-or label">Or join as someone new</p>
            </div>
          )}
          <label className="field">
            <span>Your name (shown to the group)</span>
            <input
              className="b-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={32}
              autoComplete="given-name"
              placeholder="e.g. Priya"
              required
              autoFocus
            />
          </label>
          {error && <p className="error" role="alert">{error}</p>}
          <button className="b-btn b-btn-primary b-btn-lg" disabled={busy || !name.trim()}>
            {busy ? "Joining…" : "Join the huddle"}
          </button>
        </form>
      )}
    </main>
    </>
  );
}
