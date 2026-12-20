import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { clean, fail, readJson } from "@/lib/http";
import { colorFor, shortId } from "@/lib/ids";

// POST /api/huddle  { title, hostName, tz }  ->  { id, memberId }
export async function POST(req: Request) {
  const body = await readJson(req);
  const title = clean(body.title, 140);
  const hostName = clean(body.hostName, 32);
  let tz = clean(body.tz, 64) || "Asia/Kolkata";
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
  } catch {
    tz = "Asia/Kolkata";
  }
  if (!title) return fail("Say what you're planning.");
  if (!hostName) return fail("Add your name.");

  const sql = db();
  const id = shortId(8);
  const memberId = shortId(12);
  await sql.transaction([
    sql`insert into huddles (id, title, host_id, tz, plan) values (${id}, ${title}, ${memberId}, ${tz}, ${JSON.stringify({ title })}::jsonb)`,
    sql`insert into members (id, huddle_id, name, color) values (${memberId}, ${id}, ${hostName}, ${colorFor(0)})`,
    // The one-line brief is the first message, so the planner reads it like everything else.
    sql`insert into messages (huddle_id, member_id, body) values (${id}, ${memberId}, ${title})`,
  ]);
  return NextResponse.json({ id, memberId }, { status: 201 });
}
