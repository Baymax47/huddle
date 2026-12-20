import type { PlanFacts } from "./types";

export function fmtTime(hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  if (Number.isNaN(h)) return hhmm;
  const suffix = h >= 12 ? "pm" : "am";
  const hr = h % 12 === 0 ? 12 : h % 12;
  return `${hr}:${String(m || 0).padStart(2, "0")} ${suffix}`;
}

export function whenLabel(plan: PlanFacts): string {
  if (!plan.date) return plan.time ? fmtTime(plan.time) : "Date to be confirmed";
  const [y, m, d] = plan.date.split("-").map(Number);
  const day = new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  return plan.time ? `${day}, ${fmtTime(plan.time)}` : day;
}
