import type { ReactNode } from "react";

/* Small line icons, one per step. Decorative. */
const I = {
  start: (
    <svg viewBox="0 0 24 24">
      <path d="M12 4v16M4 12h16" />
    </svg>
  ),
  link: (
    <svg viewBox="0 0 24 24">
      <path d="M10 14l4-4M8.5 11.5l-2 2a3.5 3.5 0 0 0 5 5l2-2M15.5 12.5l2-2a3.5 3.5 0 0 0-5-5l-2 2" />
    </svg>
  ),
  chat: (
    <svg viewBox="0 0 24 24">
      <path d="M4 5h16v11H10l-4 3v-3H4z" />
    </svg>
  ),
  clash: (
    <svg viewBox="0 0 24 24">
      <path d="M4 8h15l-4-4M20 16H5l4 4" />
    </svg>
  ),
  burn: (
    <svg viewBox="0 0 24 24">
      <path d="M12 3c1 4 5 5.5 5 10a5 5 0 0 1-10 0c0-2.5 1.5-3.5 2-5 1 1.5 1.5 2.5 3 2.5 0-3-1-4.5 0-7.5z" />
    </svg>
  ),
};

interface Step {
  title: string;
  body: string;
  icon: ReactNode;
  peek: ReactNode;
}

const STEPS: Step[] = [
  {
    title: "Start a huddle",
    body: "Type one line about the plan, or paste the group chat you already have.",
    icon: I.start,
    peek: (
      <div className="hs-peek-start">
        <span className="hs-field">Fri dinner, 6 of us</span>
        <span className="hs-btn">Start &rarr;</span>
      </div>
    ),
  },
  {
    title: "Share the link",
    body: "Drop it in the group. Friends join with just their name. No app, no sign-up.",
    icon: I.link,
    peek: (
      <div className="hs-peek-link">
        <span className="hs-wa">Join the plan &darr;</span>
        <span className="hs-field">huddle / h / 55tg</span>
      </div>
    ),
  },
  {
    title: "Talk it out",
    body: "Chat like normal. When, where, budget and who does what fill in beside you.",
    icon: I.chat,
    peek: (
      <div className="hs-peek-chat">
        <span className="hs-bub">Fri, after 9?</span>
        <span className="hs-fact">
          <i>When</i> Fri &middot; 9 pm
        </span>
      </div>
    ),
  },
  {
    title: "Settle clashes",
    body: "Huddle spots when people disagree and offers real fixes. One tap each.",
    icon: I.clash,
    peek: (
      <div className="hs-peek-clash">
        <span className="hs-clash">&#8377;1,000 vs &#8377;600 cap</span>
        <span className="hs-fix">Cap at &#8377;600 &#10003;</span>
      </div>
    ),
  },
  {
    title: "Lock & burn",
    body: "Everyone approves, the chat burns, and each person gets their own ticket.",
    icon: I.burn,
    peek: (
      <div className="hs-peek-ticket">
        <span className="hs-tk-top">Admit one</span>
        <span className="hs-tk-name">Sam</span>
        <span className="hs-tk-when">Fri 25 &middot; 9 pm</span>
      </div>
    ),
  },
];

/** "How it works": five equal cards in a row, each with one small preview of that moment in the app. */
export default function HowItWorks() {
  return (
    <ol className="hs">
      {STEPS.map((s, i) => (
        <li key={s.title} className={`hs-card hs-${i + 1}`}>
          <div className="hs-top">
            <span className="hs-num" aria-hidden="true">
              {String(i + 1).padStart(2, "0")}
            </span>
            <span className="hs-icon" aria-hidden="true">
              {s.icon}
            </span>
          </div>
          <h3>
            <span className="sr-only">Step {i + 1}: </span>
            {s.title}
          </h3>
          <p>{s.body}</p>
          <div className="hs-peek" aria-hidden="true">
            {s.peek}
          </div>
        </li>
      ))}
    </ol>
  );
}
