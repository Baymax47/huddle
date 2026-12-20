import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { clean, fail, readJson } from "@/lib/http";
import { MAX_MEMBERS, colorFor, shortId } from "@/lib/ids";
import { parseChat } from "@/lib/whatsapp";

/**
 * POST /api/huddle/import  { chat, hostName, title?, tz? }  ->  { id, memberId, people, messages }
 * Turns a pasted WhatsApp chat into a huddle: one member per speaker, their messages in order.
 * The planner then reads it like any live chat.
 */
export async function POST(req: Request) {
  const body = await readJson(req);
  const raw = typeof body.chat === "string" ? body.chat.slice(0, 120_000) : "";
  const hostName = clean(body.hostName, 32);
  let tz = clean(body.tz, 64) || "Asia/Kolkata";
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
  } catch {
    tz = "Asia/Kolkata";
  }
  if (!hostName) return fail("Add your name.");
  const lines = parseChat(raw, 300);
  if (lines.length < 2) {
    return fail("Couldn't read that chat. Paste a WhatsApp export, or lines like \u201cPriya: I'm free Saturday\u201d.");
  }

  // Speakers, most active first, capped. The host is whichever speaker matches their name.
  const counts = new Map<string, number>();
  for (const l of lines) counts.set(l.name, (counts.get(l.name) ?? 0) + 1);
  const lower = hostName.toLowerCase();
  const hostSpeaker =
    [...counts.keys()].find((n) => n.toLowerCase() === lower) ??
    [...counts.keys()].find((n) => n.toLowerCase().split(/\s+/)[0] === lower.split(/\s+/)[0]);
  const others = [...counts.entries()]
    .filter(([n]) => n !== hostSpeaker)
    .sort((a, b) => b[1] - a[1])
    .slice(0, MAX_MEMBERS - 1)
    .map(([n]) => n);

  const id = shortId(8);
  const hostId = shortId(12);
  const memberIds = new Map<string, string>();
  if (hostSpeaker) memberIds.set(hostSpeaker, hostId);
  others.forEach((n) => memberIds.set(n, shortId(12)));

  // Display names: first names when they're unique, so tags stay short.
  const firstName = (n: string) => n.split(/\s+/)[0];
  const display = (n: string) =>
    [...memberIds.keys()].filter((x) => firstName(x) === firstName(n)).length > 1 ? n : firstName(n);

  const title = clean(body.title, 140) || `Plan from ${display(hostSpeaker ?? others[0] ?? hostName)}'s group chat`;
  const kept = lines.filter((l) => memberIds.has(l.name));

  const sql = db();
  let i = 1;
  await sql.transaction([
    sql`insert into huddles (id, title, host_id, tz, plan) values (${id}, ${title}, ${hostId}, ${tz}, ${JSON.stringify({ title })}::jsonb)`,
    sql`insert into members (id, huddle_id, name, color) values (${hostId}, ${id}, ${hostSpeaker ? display(hostSpeaker) : hostName}, ${colorFor(0)})`,
    ...others.map((n) => sql`insert into members (id, huddle_id, name, color, claimed) values (${memberIds.get(n)}, ${id}, ${display(n)}, ${colorFor(i++)}, false)`),
    sql`insert into messages (huddle_id, member_id, body, kind) values (${id}, ${hostId}, ${`Imported ${kept.length} messages from the group chat`}, 'system')`,
    ...kept.map((l) => sql`insert into messages (huddle_id, member_id, body) values (${id}, ${memberIds.get(l.name)}, ${l.body})`),
  ]);

  return NextResponse.json(
    { id, memberId: hostId, people: memberIds.size + (hostSpeaker ? 0 : 1), messages: kept.length },
    { status: 201 },
  );
}
