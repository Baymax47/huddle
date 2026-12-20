/**
 * Parse a pasted WhatsApp chat export (Android or iPhone), or plain "Name: message" lines,
 * into speakers and messages. Media, deletions and system notices are dropped.
 */
export interface ParsedLine {
  name: string;
  body: string;
}

// [20/12/26, 8:01:23 PM] Priya: hi     |     20/12/2026, 20:01 - Priya: hi     |     12/20/26, 8:01 pm - Priya: hi
const STAMPED = /^\u200e?\[?(\d{1,4}[./-]\d{1,2}[./-]\d{1,4}),?\s+(\d{1,2}[:.]\d{2}(?:[:.]\d{2})?\s*(?:[ap]\.?\s?m\.?)?)\]?\s*(?:-|\u2013)?\s*([^:]{1,40}?):\s(.*)$/i;
const PLAIN = /^([A-Za-z\u00C0-\u024F\u0900-\u097F][\w .'\u00C0-\u024F\u0900-\u097F-]{0,30}):\s+(.+)$/;
const SKIP = /<media omitted>|image omitted|video omitted|sticker omitted|audio omitted|gif omitted|document omitted|this message was deleted|you deleted this message|messages and calls are end-to-end encrypted|<this message was edited>/i;

export function parseChat(raw: string, maxLines = 400): ParsedLine[] {
  const out: ParsedLine[] = [];
  const lines = raw.replace(/\r\n?/g, "\n").split("\n");
  const stamped = lines.some((l) => STAMPED.test(l));
  for (const line of lines) {
    const text = line.replace(/[\u200e\u200f\u202a-\u202e]/g, "").trimEnd();
    if (!text.trim()) continue;
    const m = stamped ? text.match(STAMPED) : text.match(PLAIN);
    if (m) {
      const name = (stamped ? m[3] : m[1]).replace(/^~\s*/, "").trim();
      const body = (stamped ? m[4] : m[2]).trim();
      if (!name || SKIP.test(body)) continue;
      out.push({ name: name.slice(0, 32), body: body.replace(/<This message was edited>/i, "").trim().slice(0, 500) });
    } else if (out.length && stamped && !STAMPED.test(text) && !/^\[?\d{1,4}[./-]\d{1,2}[./-]\d{1,4}/.test(text)) {
      // A message that ran over several lines.
      const last = out[out.length - 1];
      last.body = `${last.body}\n${text.trim()}`.slice(0, 500);
    }
  }
  return out.filter((l) => l.body).slice(-maxLines);
}
