# Huddle

**Plan it together. Burn the chat.**

Huddle turns a messy group chat into one live plan. The plan screen is generated with OpenUI and changes with where the group is stuck. When everyone approves, the chat burns and each person gets their own ticket: their tasks, a calendar invite, and what they owe for anything someone paid.

**Live:** https://huddle-nu-two.vercel.app
**Demo video:** https://www.youtube.com/watch?v=HKi1wEkRzbc
**Track:** Application · also entered for Best Use of Monid

## The problem
Group plans die in group chats: 247 unread messages, and still nobody knows what was decided, who's booking, or who owes whom.

## Try it in 2 minutes
1. Open the live link and **start a huddle** (e.g. "Saturday dinner in Indiranagar").
2. Open the invite link in a **private window** and join with another name. That's your second person.
3. Chat as both people: a time, a budget (say ₹1,000 vs ₹600), "I'm vegetarian".
4. Watch the plan panel: facts fill in with **who said them**, a red **clash card** appears with one-tap fixes, and **real places from Monid** show up with why each one fits.
5. Approve as both people. The **chat burns** and the tickets page opens.
6. Optional: **reopen** the plan with a reason ("table only at 8") and see what changed, or open **Split the bill** after the dinner.

## What it does
1. **Start a huddle** with one line, or **paste an exported WhatsApp chat**. Everyone in it becomes a member and the plan builds from what was already said.
2. **Share the link.** Friends join with just their name. No app, no sign-up.
3. **Talk it out.** A live plan panel sits beside the chat: when, where, budget, who does what. Every fact shows **who set it**, and tapping it shows their exact words.
4. **Settle clashes.** Budget, time and diet clashes are detected **in code** and shown as red cards with 2–3 one-tap fixes, including real cheaper or vegetarian places found through Monid.
5. **Lock & burn.** The plan locks when everyone approves (or the host locks it). The chat burns and each person gets a ticket image with their tasks, a calendar invite, what they owe (only for money someone actually wrote in the chat, like "I paid ₹1,200 advance") and a QR code back to the plan.
6. **Plans change.** Anyone can reopen a locked plan with a reason. The chat comes back, everyone who turned on alerts gets a push notification, and when it locks again the tickets page shows exactly what changed (e.g. `When: Sat 9 pm → Sat 8 pm`).
7. **Split the bill after.** The tickets page has a **Split the bill** panel for after the dinner: add who paid what, Huddle works out the fewest payments, people mark "paid back", and every ticket updates.

Also: a personal **"Your move"** card for each person, and a **nudge card** for the host with ready-to-send WhatsApp messages for people who haven't replied.

## How OpenUI is used
The plan panel is an OpenUI program (`src/openui`). A custom brutalist component library defines `Board`, `Row`, `Headline`, `Facts/Fact`, `Meter`, `Clash`, `Ask`, `Options/Option`, `Note`, `Tasks`, `Split` and `TicketPreview`.
- The **stage** (gathering → choosing → conflict → ready) is computed in code (`src/lib/rules.ts`). The model gets a different layout brief for each stage, so **every answer produces a different screen**: one question to answer, real options to vote on, red clash cards with fixes, or a ticket preview with approve-and-lock.
- Every generated program is validated with the OpenUI parser (`Board` root, complete, no errors, no unresolved refs). If it fails twice, a stage-aware screen built in code is used, so the panel never breaks.
- Everything on the screen is tappable: clash fixes, options, questions and tasks post back into the chat.

## How Monid is used
`src/lib/monid.ts`, `src/lib/planner.ts → findOptions`
- When the group needs a venue, Huddle calls Monid **at runtime**: `litescrape /google/maps` for places (`surf /search/web` for movies and concerts).
- If that fails, it falls back to Monid **discover** (free), then **inspect** (free) to read the endpoint's schema, then **run** (paid).
- Results are mapped to options **in code** (no model in between, so no invented places). Each option gets a "why it fits" line computed against everyone's budget and diet.
- Calls are cached per query and paid runs are capped per huddle, so cost stays tiny.

## How a message becomes a screen
`src/lib/planner.ts → runPlanner`
1. **Read the chat.** Nebius (Nemotron Lightning) turns the conversation into structured fields: when, where, budget, people, tasks, money paid. These are saved straight away, so facts appear in a few seconds.
2. **Check it in code.** Trust rules (below) drop anything nobody actually said, then `rules.ts` works out clashes, the stage and how ready the plan is.
3. **Find real places.** If the group needs a venue, Monid fetches live options.
4. **Draw the screen.** Nebius (DeepSeek) writes the plan screen in OpenUI Lang with our components; it's validated and saved, and every phone in the huddle picks it up.

## Trust rules (done in code, not by the model)
- Dates: a 14-day calendar is computed in code and the weekday is corrected if the model gets it wrong.
- "Set by" tags are kept only when the quoted words really appear in that person's messages.
- Diet and budget limits are kept only when that person said them.
- Money from the chat is kept only if the payer actually wrote that amount. "I'll book" with no amount becomes a task, not a bill.
- Bill split, clashes, readiness, "your move" and the what-changed diff are plain code.
- A plan update that finishes after the plan was locked is discarded, so locked plans never change silently.

## Stack
Next.js 16 (App Router, React 19) · OpenUI (`@openuidev/react-lang`, `@openuidev/lang-core`) · Nebius Token Factory (DeepSeek for the screen, Nemotron Lightning for reading the chat, Qwen as backup) · Monid · Neon Postgres · Web Push · Vercel

## Project layout
```
src/openui/        OpenUI component library, specs and the prompt for the plan screen
src/lib/planner.ts the pipeline: Nebius → trust rules → Monid → OpenUI screen
src/lib/rules.ts   stages, clashes, readiness, "why it fits", "your move"
src/lib/monid.ts   Monid client: discover, inspect, run, with caching and a cost cap
src/lib/split.ts   bill split with the fewest payments
src/app/api/       huddle, join, message, approve, lock, reopen, expense, ticket image, calendar file
src/components/    chat, plan panel, tickets, split the bill, alerts
schema.sql         database tables
```

## Run locally
```
npm install
psql "$DATABASE_URL" -f schema.sql   # once, on an empty Postgres / Neon database
npm run dev
```
`.env.local` needs:
```
DATABASE_URL=        # Neon (or any Postgres)
NEBIUS_API_KEY=
MONID_API_KEY=
VAPID_PUBLIC_KEY=    # for plan alerts (npx web-push generate-vapid-keys)
VAPID_PRIVATE_KEY=
VAPID_SUBJECT=       # e.g. https://your-domain or mailto:you@example.com
# optional: NEBIUS_MODEL (screen), NEBIUS_JSON_MODEL (reading the chat), MONID_API_BASE_URL
```
OpenUI runs as a library in the app, so it needs no key.
Checks: `npm run typecheck` and `npx eslint .` both pass.
