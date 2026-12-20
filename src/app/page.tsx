"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import HowItWorks from "@/components/HowItWorks";
import SiteNav from "@/components/SiteNav";
import { setMemberId } from "@/lib/session";

const EXAMPLES = [
  "Saturday dinner in Indiranagar, 6 of us, ₹800 each",
  "Movie night this Friday, something funny",
  "Goa trip in January, 4 friends",
];

const TICKER = [
  "247 unread messages",
  "“so are we going or not?”",
  "“idk you pick”",
  "“who's booking?”",
  "“wait what time again”",
  "“I'll pay you back later”",
  "“can someone summarise?”",
];

export default function Home() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [name, setName] = useState("");
  const [mode, setMode] = useState<"new" | "paste">("new");
  const [chat, setChat] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const res =
        mode === "paste"
          ? await fetch("/api/huddle/import", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ chat, hostName: name, title, tz }),
            })
          : await fetch("/api/huddle", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ title, hostName: name, tz }),
            });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Couldn't start the huddle. Try again.");
      setMemberId(data.id, data.memberId);
      router.push(`/h/${data.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't start the huddle. Try again.");
      setBusy(false);
    }
  }

  return (
    <div className="landing">
      <SiteNav>
        <a href="#start" className="b-btn b-btn-sm b-btn-primary">
          Start a huddle
        </a>
      </SiteNav>

      <header className="l-wrap l-hero">
        <div>
          <p className="l-kicker label">For every group chat that never decides anything</p>
          <h1 className="l-title">
            Plan it together. <em>Burn the chat.</em>
          </h1>
          <p className="l-lede">
            Huddle turns a messy group chat into one live plan. Real places, a fair bill split, and who&rsquo;s
            doing what, built while you talk. Then the chat burns and everyone leaves with a ticket.
          </p>
          <div className="l-ctas">
            <a href="#start" className="b-btn b-btn-lg b-btn-primary">
              Start a huddle
            </a>
            <a href="#how" className="b-btn b-btn-lg">
              How it works
            </a>
          </div>
          <p className="l-note">Free. Works on any phone. Your friends just need the link.</p>
        </div>

        <div className="l-collage" aria-hidden="true">
          <div className="l-card l-chatcard">
            <span className="label">Group chat · 247 unread</span>
            <div className="l-bubble">Sat? Sun? I&rsquo;m free after 7</div>
            <div className="l-bubble">nothing over ₹600 pls 😭</div>
            <div className="l-bubble">I&rsquo;m veg btw</div>
            <div className="l-bubble">idk you guys pick</div>
          </div>
          <div className="l-card l-plancard">
            <span className="label">Live plan</span>
            <h3>Saturday dinner</h3>
            <div className="l-mini-clash">Rooftop vs Sam&rsquo;s ₹600 cap → pick one</div>
            <div className="l-mini-facts">
              <div>
                <span className="label">When</span>
                <b>Sat, 8 pm</b>
              </div>
              <div>
                <span className="label">Where</span>
                <b>Toit · 4.5★</b>
              </div>
              <div>
                <span className="label">Budget</span>
                <b>₹600 each</b>
              </div>
              <div>
                <span className="label">Tasks</span>
                <b>Priya books</b>
              </div>
            </div>
          </div>
          <div className="l-card l-ticketcard">
            <span className="label">Admit one · Sam</span>
            <strong>Bring the cake</strong>
            <span>Pay Aryan ₹400</span>
          </div>
        </div>
      </header>

      <main id="main">
      <div className="l-ticker" aria-hidden="true">
        <div className="l-ticker-track">
          {[...TICKER, ...TICKER].map((t, i) => (
            <span key={i}>{t}</span>
          ))}
        </div>
      </div>

      <section id="how" className="l-wrap l-section" aria-labelledby="how-title">
        <div className="l-section-head">
          <h2 id="how-title" className="l-h2">Five steps. One plan.</h2>
          <p className="l-lede" style={{ margin: 0, maxWidth: "34ch" }}>
            From &ldquo;we should hang out&rdquo; to a locked plan in about the time it takes to read this page.
          </p>
        </div>
        <HowItWorks />
      </section>

      <section className="l-wrap l-section bn-section" aria-labelledby="bn-title">
        <div className="l-section-head">
          <h2 id="bn-title" className="l-h2">What makes it work</h2>
          <p className="l-lede" style={{ margin: 0, maxWidth: "34ch" }}>
            The screen changes with the conversation. The maths and the rules are done in code, so they&rsquo;re
            always right.
          </p>
        </div>
        <div className="bn-grid">
          <article className="bn-card bn-places">
            <span className="bn-tag label">Live data via Monid</span>
            <h3>Real places, not guesses</h3>
            <p>Actual restaurants with ratings and map links, checked against everyone&rsquo;s budget and diet.</p>
            <div className="bn-demo bn-option" aria-hidden="true">
              <div className="bn-option-head">
                <b>Moai, Koramangala</b>
                <span>4.6★</span>
              </div>
              <ul>
                <li>Veg menu for Priya</li>
                <li>Fits everyone&rsquo;s budget</li>
              </ul>
            </div>
          </article>

          <article className="bn-card bn-screen">
            <span className="bn-tag label">The screen changes</span>
            <h3>The right screen for the moment</h3>
            <p>The plan screen changes with where your group is stuck.</p>
            <ol className="bn-demo bn-stages" aria-hidden="true">
              <li>
                <b>Gathering</b>
                <span>One question to answer</span>
              </li>
              <li>
                <b>Choosing</b>
                <span>Real options to vote on</span>
              </li>
              <li className="bn-stage-clash">
                <b>Clash</b>
                <span>A red card with fixes</span>
              </li>
              <li className="bn-stage-ready">
                <b>Ready</b>
                <span>Approve and lock</span>
              </li>
            </ol>
          </article>

          <article className="bn-card bn-paste">
            <span className="bn-tag label">Bring your chat</span>
            <h3>Paste the group chat</h3>
            <p>Export from WhatsApp and paste it in. Everything already said turns into the plan.</p>
            <div className="bn-demo bn-pastebox" aria-hidden="true">
              <span>9:15 PM - Priya: I&rsquo;m veg</span>
              <span>9:16 PM - Sam: max 600</span>
            </div>
          </article>

          <article className="bn-card bn-split">
            <span className="bn-tag label">Fair money</span>
            <h3>The bill splits itself</h3>
            <p>The fewest payments to settle up, worked out in code.</p>
            <ul className="bn-demo bn-pays" aria-hidden="true">
              <li>
                <span>Sam → Priya</span>
                <b>₹400</b>
              </li>
              <li>
                <span>Sam → Aryan</span>
                <b>₹100</b>
              </li>
            </ul>
          </article>

          <article className="bn-card bn-move">
            <span className="bn-tag label">Just for you</span>
            <h3>Your move</h3>
            <p>Everyone sees only what&rsquo;s on them: a task, a payment, a question.</p>
            <ul className="bn-demo bn-moves" aria-hidden="true">
              <li>
                <i>☐</i> Book the table
              </li>
              <li>
                <i>✓</i> Approve the plan
              </li>
            </ul>
          </article>

          <article className="bn-card bn-ticket">
            <div className="bn-ticket-copy">
              <span className="bn-tag label">Take it with you</span>
              <h3>A ticket for everyone</h3>
              <p>
                When the plan locks, each person downloads their own ticket with the time, place, their tasks and what
                they owe. Plus a calendar invite and a QR back to the plan.
              </p>
            </div>
            <div className="bn-demo bn-stub" aria-hidden="true">
              <div className="bn-stub-top">
                <b>Huddle</b>
                <span>Admit one</span>
              </div>
              <div className="bn-stub-name">Sam</div>
              <div className="bn-stub-when">
                <b>Fri 25</b> 9:00 pm · Moai
              </div>
              <div className="bn-stub-qr" />
            </div>
          </article>
        </div>
      </section>

      <section id="start" className="l-startband" aria-labelledby="start-title">
        <div className="l-wrap l-start2">
          <div className="l-start-copy">
            <p className="label l-start-kicker">Takes about 20 seconds</p>
            <h2 id="start-title">
              Start your <span>huddle.</span>
            </h2>
            <p className="l-start-lede">
              One line is enough. You&rsquo;ll get a link to drop straight into the group chat.
            </p>
            <ul className="l-start-points">
              <li>No sign-up, no app</li>
              <li>Friends join with just a name</li>
              <li>Free to use</li>
            </ul>
          </div>

          <form className="l-startcard" onSubmit={start}>
            <div className="l-startcard-tabs" role="tablist" aria-label="How to start">
              <button
                type="button"
                role="tab"
                aria-selected={mode === "new"}
                className={mode === "new" ? "is-on" : undefined}
                onClick={() => setMode("new")}
              >
                New huddle
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "paste"}
                className={mode === "paste" ? "is-on" : undefined}
                onClick={() => setMode("paste")}
              >
                Paste a chat
              </button>
            </div>
            <div className="l-startcard-body" role="tabpanel">
              {mode === "new" ? (
                <>
                  <label className="field l-field">
                    <span>
                      <b aria-hidden="true">1</b> What are you planning?
                    </span>
                    <input
                      className="b-input"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g. Saturday dinner, 6 of us"
                      maxLength={140}
                      required
                    />
                  </label>
                  <div className="chips" role="group" aria-label="Or pick an example">
                    {EXAMPLES.map((ex) => (
                      <button
                        type="button"
                        key={ex}
                        className="chip"
                        aria-pressed={title === ex}
                        onClick={() => setTitle(ex)}
                      >
                        {ex}
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <label className="field l-field">
                  <span>
                    <b aria-hidden="true">1</b> Paste your group chat
                  </span>
                  <textarea
                    className="b-input l-paste"
                    value={chat}
                    onChange={(e) => setChat(e.target.value)}
                    placeholder={"WhatsApp: open the group \u2192 \u22ee \u2192 More \u2192 Export chat \u2192 Without media, then paste it here.\n\nOr just type lines like:\nPriya: Saturday works, max 800\nSam: I'm free after 9"}
                    rows={7}
                    maxLength={120000}
                    required
                  />
                  <small className="l-paste-hint">Everyone in the chat becomes a member, and the plan builds from what was already said.</small>
                </label>
              )}
              <label className="field l-field">
                <span>
                  <b aria-hidden="true">2</b> {mode === "paste" ? "Your name, as it appears in the chat" : "Your name"}
                </span>
                <input
                  className="b-input"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={32}
                  autoComplete="given-name"
                  placeholder="What your friends call you"
                  required
                />
              </label>
              {error && (
                <p className="error" role="alert">
                  {error}
                </p>
              )}
              <button className="b-btn b-btn-lg l-start-cta" disabled={busy}>
                {busy ? (mode === "paste" ? "Reading the chat…" : "Starting…") : mode === "paste" ? "Turn chat into a plan →" : "Start huddle →"}
              </button>
              <p className="l-start-fine">Next screen: your invite link, ready to copy or send on WhatsApp.</p>
            </div>
          </form>
        </div>
      </section>

      </main>

      <footer className="l-footer">
        <div className="l-wrap">
          <span>Built for the OpenUI &ldquo;Burn the Chat&rdquo; buildathon.</span>
          <span className="l-stack label">
            <span>OpenUI</span>
            <span>Nebius</span>
            <span>Monid</span>
            <span>Neon</span>
          </span>
        </div>
      </footer>
    </div>
  );
}
