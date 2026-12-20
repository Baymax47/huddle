import { db } from "@/lib/db";
import { fail } from "@/lib/http";
import type { PlanFacts } from "@/lib/types";

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");

// GET /api/huddle/:id/ics?member=<memberId>  ->  calendar file with that person's tasks
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const memberId = new URL(req.url).searchParams.get("member") ?? "";
  const sql = db();
  const [h] = await sql`select title, plan, tz from huddles where id = ${id}`;
  if (!h) return fail("Huddle not found.", 404);
  const plan = h.plan as PlanFacts;
  if (!plan.date) return fail("The plan has no date yet.", 409);

  const tasks = (await sql`select body from tasks where huddle_id = ${id} and member_id = ${memberId}`) as { body: string }[];
  const d = plan.date.replace(/-/g, "");
  let start: string;
  let end: string;
  if (plan.time) {
    const [hh, mm] = plan.time.split(":").map(Number);
    const endT = plan.end_time ? plan.end_time.split(":").map(Number) : [Math.min(hh + 3, 23), mm];
    const t = (a: number, b: number) => `${String(a).padStart(2, "0")}${String(b || 0).padStart(2, "0")}00`;
    start = `DTSTART;TZID=${h.tz}:${d}T${t(hh, mm)}`;
    end = `DTEND;TZID=${h.tz}:${d}T${t(endT[0], endT[1])}`;
  } else {
    start = `DTSTART;VALUE=DATE:${d}`;
    const next = new Date(Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8) + 1));
    end = `DTEND;VALUE=DATE:${next.toISOString().slice(0, 10).replace(/-/g, "")}`;
  }

  const where = [plan.place, plan.address || plan.area].filter(Boolean).join(", ");
  const desc = [
    "Planned with Huddle.",
    tasks.length ? `Your tasks: ${tasks.map((t) => t.body).join("; ")}` : "",
  ].filter(Boolean).join("\n");

  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Huddle//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${id}-${memberId || "group"}@huddle`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`,
    start,
    end,
    `SUMMARY:${esc(h.title)}`,
    where ? `LOCATION:${esc(where)}` : "",
    `DESCRIPTION:${esc(desc)}`,
    "BEGIN:VALARM",
    "TRIGGER:-PT2H",
    "ACTION:DISPLAY",
    `DESCRIPTION:${esc(h.title)}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ].filter(Boolean).join("\r\n");

  const file = h.title.replace(/[^a-z0-9]+/gi, "-").toLowerCase() || "huddle";
  return new Response(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${file}.ics"`,
    },
  });
}
