"use client";

import { useEffect, useRef, useState } from "react";

/** Copy text, falling back to a hidden textarea where the Clipboard API is blocked. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    ta.remove();
    return ok;
  }
}

export function inviteUrl(huddleId: string): string {
  return typeof window === "undefined" ? `/h/${huddleId}` : `${window.location.origin}/h/${huddleId}`;
}

/** The link in a box, a Copy button, and WhatsApp/share shortcuts. */
export function InviteLink({ huddleId, title }: { huddleId: string; title: string }) {
  const [url, setUrl] = useState(`/h/${huddleId}`);
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const [canShare, setCanShare] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // The full link and navigator.share are browser-only, so set them after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setUrl(inviteUrl(huddleId));
    setCanShare(typeof navigator.share === "function");
  }, [huddleId]);

  async function copy() {
    const ok = await copyText(url);
    setState(ok ? "copied" : "failed");
    if (!ok) inputRef.current?.select();
    setTimeout(() => setState("idle"), 2200);
  }

  const message = `Help plan "${title}" on Huddle: ${url}`;

  return (
    <div className="invite">
      <div className="invite-row">
        <input
          ref={inputRef}
          className="b-input invite-url"
          value={url}
          readOnly
          aria-label="Invite link"
          onFocus={(e) => e.currentTarget.select()}
        />
        <button className="b-btn b-btn-primary" onClick={copy}>
          {state === "copied" ? "Copied" : "Copy link"}
        </button>
      </div>
      {state === "failed" && <p className="invite-hint">Couldn&rsquo;t copy automatically. The link is selected: press Ctrl+C.</p>}
      <div className="invite-row">
        <a className="b-btn b-btn-sm invite-wa" href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer">
          Send on WhatsApp
        </a>
        {canShare && (
          <button
            className="b-btn b-btn-sm"
            onClick={() => navigator.share({ title, text: `Help plan "${title}" on Huddle`, url }).catch(() => {})}
          >
            More ways to share
          </button>
        )}
      </div>
    </div>
  );
}

/** Modal sheet with the invite link. Closes on Esc or backdrop click. */
export function InviteSheet({
  huddleId,
  title,
  onClose,
  heading = "Invite your group",
  lede = "Anyone with this link joins with just their name. No app, no sign-up.",
}: {
  huddleId: string;
  title: string;
  onClose: () => void;
  heading?: string;
  lede?: string;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div
        className="sheet b-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="invite-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sheet-head">
          <h2 id="invite-title">{heading}</h2>
          <button ref={closeRef} className="sheet-close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        <p className="sheet-lede">{lede}</p>
        <InviteLink huddleId={huddleId} title={title} />
      </div>
    </div>
  );
}
