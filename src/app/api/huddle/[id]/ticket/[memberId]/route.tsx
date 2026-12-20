import QRCode from "qrcode";
import { ImageResponse } from "next/og";
import { fmtTime } from "@/lib/format";
import { fail } from "@/lib/http";
import { loadTicket } from "@/lib/ticket-data";

export const runtime = "nodejs";

/** Fetch a static TTF instance from Google Fonts, subset to the text we draw. */
async function googleFont(spec: string, text: string): Promise<ArrayBuffer | null> {
  try {
    const css = await (await fetch(`https://fonts.googleapis.com/css2?family=${spec}&text=${encodeURIComponent(text)}`)).text();
    const url = css.match(/src: url\((.+?)\) format\('(opentype|truetype)'\)/)?.[1];
    return url ? await (await fetch(url)).arrayBuffer() : null;
  } catch {
    return null;
  }
}

const INK = "#000000";
const PAPER = "#FFFFFF";
const GROUND = "#FFE500";
const W = 1080;
const H = 1600;

/** A real QR code back to the huddle, drawn as one SVG path and embedded as an image. */
function qrDataUri(text: string): string {
  const qr = QRCode.create(text, { errorCorrectionLevel: "M" });
  const n = qr.modules.size;
  let d = "";
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.modules.get(x, y)) d += `M${x + 2} ${y + 2}h1v1h-1z`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n + 4} ${n + 4}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

/** Deterministic "barcode" from the ticket number: decoration, not a real code. */
function bars(seed: string): number[] {
  let h = 2166136261;
  const out: number[] = [];
  for (let i = 0; i < 46; i++) {
    h ^= seed.charCodeAt(i % seed.length) + i;
    h = Math.imul(h, 16777619) >>> 0;
    out.push(2 + (h % 4) * 2);
  }
  return out;
}

// GET /api/huddle/:id/ticket/:memberId  ->  PNG ticket for one person
export async function GET(req: Request, { params }: { params: Promise<{ id: string; memberId: string }> }) {
  const { id, memberId } = await params;
  const t = await loadTicket(id, memberId);
  if (!t) return fail("Ticket not found.", 404);

  const plan = t.plan;
  const index = t.members.findIndex((m) => m.id === memberId) + 1;
  const ticketNo = `${id.toUpperCase()}-${String(index).padStart(2, "0")}`;
  const qr = qrDataUri(`${new URL(req.url).origin}/h/${id}`);
  const place = plan.place || plan.area || "Place to be confirmed";
  const subPlace = plan.place ? plan.address || plan.area || "" : "";
  const who = t.members.map((m) => m.name).join(" · ");

  let dow = "DATE";
  let day = "TBC";
  let month = "";
  if (plan.date) {
    const [y, m, d] = plan.date.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    dow = dt.toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" }).toUpperCase();
    day = String(d);
    month = dt.toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" }).toUpperCase();
  }
  const time = plan.time ? fmtTime(plan.time).toUpperCase() : "TIME TBC";

  const title = t.title;
  const titleSize = title.length <= 20 ? 104 : title.length <= 34 ? 84 : title.length <= 52 ? 66 : 54;

  const allText = [
    title, place, subPlace, who, ticketNo, t.member.name, dow, day, month, time,
    ...t.tasks, ...t.moneyLines, t.shareLine ?? "",
    "HUDDLE ADMIT ONE TICKET FOR WHERE YOUR TASKS MONEY WHO'S IN Nothing assigned to you. Just show up. PLAN LOCKED 0123456789₹$€£·",
  ].join(" ");

  const [display, body, mono] = await Promise.all([
    googleFont("Archivo:wdth,wght@125,900", allText).then((f) => f ?? googleFont("Archivo+Black", allText)),
    googleFont("Archivo:wght@500", allText),
    googleFont("IBM+Plex+Mono:wght@600", allText),
  ]);
  const fonts = [
    display && { name: "Display", data: display, weight: 400 as const, style: "normal" as const },
    body && { name: "Body", data: body, weight: 400 as const, style: "normal" as const },
    mono && { name: "Mono", data: mono, weight: 400 as const, style: "normal" as const },
  ].filter(Boolean) as { name: string; data: ArrayBuffer; weight: 400; style: "normal" }[];

  const label = { fontFamily: "Mono", fontSize: 22, letterSpacing: 3, color: "#444" } as const;
  const notch = { position: "absolute", width: 64, height: 64, borderRadius: 64, background: GROUND, border: `6px solid ${INK}`, top: -32 } as const;

  const img = new ImageResponse(
    (
      <div style={{ width: W, height: H, display: "flex", background: GROUND, padding: 56, fontFamily: "Body" }}>
        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            background: PAPER,
            border: `6px solid ${INK}`,
            boxShadow: `20px 20px 0 ${INK}`,
          }}
        >
          {/* Header */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: INK, padding: "24px 40px" }}>
            <span style={{ fontFamily: "Display", fontSize: 44, color: GROUND }}>HUDDLE</span>
            <span style={{ fontFamily: "Mono", fontSize: 24, letterSpacing: 4, color: PAPER }}>ADMIT ONE</span>
          </div>

          {/* Name band */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", background: t.member.color, padding: "20px 40px", borderBottom: `6px solid ${INK}` }}>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <span style={{ fontFamily: "Mono", fontSize: 20, letterSpacing: 3, color: PAPER }}>TICKET FOR</span>
              <span style={{ fontFamily: "Display", fontSize: 64, color: PAPER, lineHeight: 1 }}>{t.member.name}</span>
            </div>
            <span style={{ fontFamily: "Mono", fontSize: 22, letterSpacing: 2, color: PAPER }}>{ticketNo}</span>
          </div>

          {/* Title */}
          <div style={{ display: "flex", padding: "40px 40px 36px" }}>
            <span style={{ fontFamily: "Display", fontSize: titleSize, lineHeight: 0.95, letterSpacing: -2 }}>{title}</span>
          </div>

          {/* Date tile + where */}
          <div style={{ display: "flex", borderTop: `6px solid ${INK}`, borderBottom: `6px solid ${INK}` }}>
            <div style={{ width: 300, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", background: INK, padding: "26px 0" }}>
              <span style={{ fontFamily: "Mono", fontSize: 26, letterSpacing: 4, color: PAPER }}>{dow}</span>
              <span style={{ fontFamily: "Display", fontSize: day.length > 2 ? 96 : 150, lineHeight: 1, color: GROUND }}>{day}</span>
              {month ? <span style={{ fontFamily: "Mono", fontSize: 22, letterSpacing: 3, color: PAPER }}>{month}</span> : null}
              <span style={{ fontFamily: "Display", fontSize: 38, color: PAPER, marginTop: 12 }}>{time}</span>
            </div>
            <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", padding: "26px 36px" }}>
              <span style={label}>WHERE</span>
              <span style={{ fontFamily: "Display", fontSize: place.length > 24 ? 46 : 58, lineHeight: 1, marginTop: 10 }}>{place}</span>
              {subPlace ? <span style={{ fontSize: 26, marginTop: 12, color: "#222" }}>{subPlace}</span> : null}
            </div>
          </div>

          {/* Tasks */}
          <div style={{ display: "flex", flexDirection: "column", padding: "32px 40px 8px" }}>
            <span style={label}>YOUR TASKS</span>
            {t.tasks.length === 0 ? (
              <span style={{ fontSize: 36, marginTop: 14 }}>Nothing assigned to you. Just show up.</span>
            ) : (
              t.tasks.slice(0, 4).map((task, i) => (
                <div key={i} style={{ display: "flex", alignItems: "center", marginTop: 14 }}>
                  <div style={{ width: 34, height: 34, border: `5px solid ${INK}`, display: "flex", marginRight: 20, flexShrink: 0 }} />
                  <span style={{ fontSize: 36, lineHeight: 1.15 }}>{task}</span>
                </div>
              ))
            )}
          </div>

          {/* Money */}
          {t.moneyLines.length > 0 ? (
            <div style={{ display: "flex", flexDirection: "column", margin: "24px 40px 0", padding: "20px 26px", background: GROUND, border: `5px solid ${INK}`, boxShadow: `8px 8px 0 ${INK}` }}>
              <span style={label}>MONEY</span>
              {t.moneyLines.slice(0, 3).map((line, i) => (
                <span key={i} style={{ fontFamily: "Display", fontSize: 44, marginTop: 8, lineHeight: 1 }}>{line}</span>
              ))}
              {t.shareLine ? <span style={{ fontSize: 26, marginTop: 10 }}>{t.shareLine}</span> : null}
            </div>
          ) : null}

          {/* Perforation with notches, then the stub */}
          <div style={{ display: "flex", flexDirection: "column", marginTop: "auto" }}>
            <div style={{ display: "flex", position: "relative", height: 0, borderTop: `6px dashed ${INK}`, marginLeft: 44, marginRight: 44 }}>
              <div style={{ ...notch, left: -82 }} />
              <div style={{ ...notch, right: -82 }} />
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", padding: "34px 40px 34px" }}>
              <div style={{ display: "flex", flexDirection: "column", maxWidth: 560 }}>
                <span style={label}>WHO&apos;S IN</span>
                <span style={{ fontSize: 28, marginTop: 8, lineHeight: 1.25 }}>{who}</span>
              </div>
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={qr} width={150} height={150} alt="" style={{ border: `4px solid ${INK}` }} />
                <span style={{ fontFamily: "Mono", fontSize: 20, letterSpacing: 4, marginTop: 8 }}>{ticketNo}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    ),
    { width: W, height: H, fonts: fonts.length ? fonts : undefined },
  );

  const download = new URL(req.url).searchParams.get("download") === "1";
  img.headers.set("Cache-Control", "no-store");
  if (download) {
    const file = `huddle-${t.title}-${t.member.name}`.replace(/[^a-z0-9]+/gi, "-").toLowerCase();
    img.headers.set("Content-Disposition", `attachment; filename="${file}.png"`);
  }
  return img;
}
