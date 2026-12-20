# Huddle

**Plan it together. Burn the chat.**
Huddle turns a messy group chat into one live plan. The plan screen is generated with OpenUI and changes with where the group is stuck. When everyone approves, the chat burns and each person gets their own ticket with their tasks and their share of the bill.

**Live:** https://huddle-nu-two.vercel.app
**Track:** Application · also entered for Best Use of Monid

## The problem
Group plans die in group chats: 247 unread messages, nobody knows what was decided, who's booking, or who owes whom.

## What it does
1. **Start a huddle** with one line, or **paste an exported WhatsApp chat**. Everyone in it becomes a member and the plan builds from what was already said.
2. **Share the link.** Friends join with just their name. No app, no sign-up.
3. **Talk it out.** A live plan panel sits beside the chat: when, where, budget, who does what. Every fact shows **who set it**, and tapping it shows their exact words.
4. **Settle clashes.** Budget, time and diet clashes are detected **in code** and shown as red cards with 2–3 one-tap fixes, including real cheaper or vegetarian places found through Monid.
5. **Lock & burn.** The plan locks when everyone approves (or the host locks it). The chat burns and each person gets a ticket image with their tasks, what they owe, a calendar invite and a QR code back to the plan.
6. **Plans change.** Anyone can reopen a locked plan with a reason. The chat comes back, everyone who turned on alerts gets a push notification, and when it locks again the tickets page shows exactly what changed (e.g. `When: Fri 8 pm → Fri 9 pm`).

Also: a personal **"Your move"** card for each person, a **nudge card** for the host with ready-to-send WhatsApp messages for people who haven't replied, and a **bill split** with the fewest payments after the party.

## How OpenUI is used
The plan panel is an OpenUI program (`src/openui`). A custom brutalist component library defines `Headline`, `Facts/Fact`, `Clash`, `Options/Option`, `Ask`, `Tasks`, `Split`, `Meter`, `TicketPreview` and more.
- The **stage** (gathering → choosing → conflict → ready) is computed in code (`src/lib/rules.ts`). The model gets a different layout brief for each stage, so **every answer produces a different screen**: one question to answer, real options to vote on, red clash cards with fixes, or a ticket preview with approve-and-lock.
- Every generated program is validated with the OpenUI parser (`Board` root, complete, no errors, no unresolved refs). If it fails twice, a stage-aware screen built in code is used, so the panel never breaks.
- Everything on the screen is tappable: clash fixes, options, questions and tasks post back into the chat.

## How Monid is used
`src/lib/monid.ts`, `src/lib/planner.ts → findOptions`
- When the group needs a venue, Huddle calls Monid **at runtime**: `litescrape /google/maps` for places (`surf /search/web` for movies and concerts).
- If that fails, it falls back to Monid **discover** (free), then **inspect** (free) to read the endpoint's schema, then **run** (paid).
- Results are mapped to options **in code** (no model in between, so no invented places). Each option gets a "why it fits" line computed against everyone's budget and diet.
- Calls are cached per query and capped per huddle, so cost stays tiny.

## Trust rules (done in code, not by the model)
- Dates: a 14-day calendar is computed in code and the weekday is corrected if the model gets it wrong.
- "Set by" tags are kept only when the quoted words really appear in that person's messages.
- Bills from the chat are kept only if the payer actually wrote that amount.
- Bill split, conflicts, readiness, "your move" and the what-changed diff are plain code.
- A plan update that finishes after the plan was locked is discarded, so locked plans never change silently.

## Stack
Next.js 16 (App Router, React 19) · OpenUI (`@openuidev/react-lang`) · Nebius Token Factory (DeepSeek for the screen, Nemotron Lightning for reading the chat, Qwen as backup) · Monid · Neon Postgres · Web Push · Vercel

## Run locally
```
npm install
npm run dev
```
`.env.local` needs:
```
DATABASE_URL=        # Neon
NEBIUS_API_KEY=
MONID_API_KEY=
OPENUI_API_KEY=
VAPID_PUBLIC_KEY=    # for plan alerts (npx web-push generate-vapid-keys)
VAPID_PRIVATE_KEY=
VAPID_SUBJECT=       # e.g. https://your-domain or mailto:you@example.com
```
