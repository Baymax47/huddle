"use client";

import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { InviteLink } from "@/components/Invite";
import type { Member, Message } from "@/lib/types";

interface Props {
  huddleId: string;
  title: string;
  memberId: string;
  members: Member[];
  messages: Message[];
  locked: boolean;
  burning: boolean;
  onSent: (message: Message) => void;
}

const STARTERS = ["Saturday 8pm works for me", "Budget around ₹800 each", "I'm vegetarian", "I'll book the table"];

export default function Chat({ huddleId, title, memberId, members, messages, locked, burning, onSent }: Props) {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const logRef = useRef<HTMLOListElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const byId = new Map(members.map((m) => [m.id, m]));
  const alone = members.length < 2;
  const chatCount = messages.filter((m) => m.kind !== "system").length;

  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [messages.length, alone]);

  async function send(e: FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    setError(null);
    try {
      const res = await fetch(`/api/huddle/${huddleId}/message`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memberId, body }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Message didn't send. Try again.");
      onSent(data.message);
      setText("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Message didn't send. Try again.");
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  }

  return (
    <div className={burning ? "chat b-card chat-burning" : "chat b-card"}>
      <ol className="chat-log" ref={logRef} aria-live="polite" aria-label="Group chat">
        {messages.map((m, i) => {
          const order = { "--i": Math.max(0, messages.length - i) } as CSSProperties;
          if (m.kind === "system") {
            return (
              <li key={m.id} className="msg-system" style={order}>
                <span>{m.body}</span>
              </li>
            );
          }
          const who = m.member_id ? byId.get(m.member_id) : undefined;
          const mine = m.member_id === memberId;
          return (
            <li key={m.id} className={mine ? "msg msg-mine" : "msg"} style={order}>
              <span className="msg-who" style={{ "--who": who?.color ?? "#000" } as CSSProperties}>
                {mine ? "You" : who?.name ?? "Someone who left"}
              </span>
              <p className="msg-body">{m.body}</p>
            </li>
          );
        })}

        {alone && !locked && (
          <li className="chat-invite">
            <p className="chat-invite-lead">It&rsquo;s just you so far. Send this link to your group:</p>
            <InviteLink huddleId={huddleId} title={title} />
          </li>
        )}
      </ol>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {!locked && chatCount <= 2 && (
        <div className="chat-starters" aria-label="Message ideas">
          {STARTERS.map((s) => (
            <button
              key={s}
              type="button"
              className="chip"
              onClick={() => {
                setText(s);
                inputRef.current?.focus();
              }}
            >
              {s}
            </button>
          ))}
        </div>
      )}

      <form className="chat-input" onSubmit={send}>
        <input
          ref={inputRef}
          className="b-input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={locked ? "The plan is locked. Chat is closed." : "When, where, budget, who brings what…"}
          aria-label="Message the group"
          maxLength={500}
          disabled={locked}
          enterKeyHint="send"
        />
        <button className="b-btn b-btn-primary" disabled={locked || sending || !text.trim()}>
          Send
        </button>
      </form>
    </div>
  );
}
