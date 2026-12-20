import Link from "next/link";
import type { ReactNode } from "react";

export function Logo() {
  // Huddle mark: two sides of an H point at each other across the gap, meeting in the middle.
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <rect x="2.5" y="2.5" width="95" height="95" rx="25.5" fill="#fbf7ee" stroke="#111" strokeWidth="5" />
      <g transform="translate(50 50) scale(1.18) translate(-50 -50)">
        <path d="M30 30L42 30L42 44L48 50L42 56L42 70L30 70Z" fill="#111" />
        <path d="M70 30L58 30L58 44L52 50L58 56L58 70L70 70Z" fill="#111" />
      </g>
    </svg>
  );
}

/** The one top bar used on every page: logo home on the left, page actions on the right. */
export default function SiteNav({ children }: { children?: ReactNode }) {
  return (
    <nav className="l-nav" aria-label="Main">
      <Link href="/" className="l-logo" aria-label="Huddle home">
        <Logo />
        Huddle
      </Link>
      {children ? <div className="l-nav-right">{children}</div> : null}
    </nav>
  );
}
