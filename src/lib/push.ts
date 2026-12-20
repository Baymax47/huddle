import webpush from "web-push";
import { db } from "@/lib/db";

let configured: boolean | null = null;

/** Sets the VAPID keys once. Returns false when they're missing, so alerts quietly switch off. */
function ready(): boolean {
  if (configured !== null) return configured;
  const pub = process.env.VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT || "https://huddle-nu-two.vercel.app";
  if (!pub || !priv) return (configured = false);
  webpush.setVapidDetails(subject.startsWith("http") || subject.startsWith("mailto:") ? subject : `mailto:${subject}`, pub, priv);
  return (configured = true);
}

export interface Alert {
  title: string;
  body: string;
  url: string;
}

/** Push an alert to every subscribed device in a huddle, except the person who caused it. Returns how many got it. */
export async function notifyHuddle(huddleId: string, exceptMemberId: string | null, alert: Alert): Promise<number> {
  if (!ready()) return 0;
  const sql = db();
  const subs = (await sql`select endpoint, p256dh, auth from push_subs
                          where huddle_id = ${huddleId} and member_id is distinct from ${exceptMemberId}`) as {
    endpoint: string;
    p256dh: string;
    auth: string;
  }[];
  const payload = JSON.stringify({ ...alert, tag: `huddle-${huddleId}` });
  const results = await Promise.allSettled(
    subs.map((s) =>
      webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, {
        TTL: 60 * 60 * 24,
        urgency: "high",
      }),
    ),
  );
  let sent = 0;
  const gone: string[] = [];
  results.forEach((r, i) => {
    if (r.status === "fulfilled") sent++;
    else {
      const code = (r.reason as { statusCode?: number })?.statusCode;
      if (code === 404 || code === 410) gone.push(subs[i].endpoint);
    }
  });
  if (gone.length) await sql`delete from push_subs where endpoint = any(${gone}) and huddle_id = ${huddleId}`;
  return sent;
}
