import { ImageResponse } from "next/og";

export const alt = "Huddle: plan it together, then burn the chat";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const INK = "#111111";
const CREAM = "#fbf7ee";
const YELLOW = "#ffe14d";

async function googleFont(spec: string, text: string): Promise<ArrayBuffer | null> {
  try {
    const css = await (await fetch(`https://fonts.googleapis.com/css2?family=${spec}&text=${encodeURIComponent(text)}`)).text();
    const url = css.match(/src: url\((.+?)\) format\('(opentype|truetype)'\)/)?.[1];
    return url ? await (await fetch(url)).arrayBuffer() : null;
  } catch {
    return null;
  }
}

function Mark({ px, stroke = 5 }: { px: number; stroke?: number }) {
  const i = stroke / 2;
  return (
    <svg width={px} height={px} viewBox="0 0 100 100">
      <rect x={i} y={i} width={100 - stroke} height={100 - stroke} rx={28 - i} fill={CREAM} stroke={INK} strokeWidth={stroke} />
      <path d="M26.4 26.4L40.56 26.4L40.56 42.92L47.64 50L40.56 57.08L40.56 73.6L26.4 73.6Z" fill={INK} />
      <path d="M73.6 26.4L59.44 26.4L59.44 42.92L52.36 50L59.44 57.08L59.44 73.6L73.6 73.6Z" fill={INK} />
    </svg>
  );
}

/** The link preview shown when someone shares a Huddle link (WhatsApp, iMessage, Slack, X). */
export default async function Image() {
  const text = "HuddlePlan it together.Burn the chat.Turn the group chat into one plan. No app, no sign-up.";
  const [bold, regular] = await Promise.all([
    googleFont("Archivo:wdth,wght@125,900", text).then((f) => f ?? googleFont("Archivo+Black", text)),
    googleFont("Archivo:wght@500", text),
  ]);
  const fonts = [
    ...(bold ? [{ name: "Display", data: bold, weight: 900 as const }] : []),
    ...(regular ? [{ name: "Body", data: regular, weight: 500 as const }] : []),
  ];

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          position: "relative",
          background: CREAM,
          border: `14px solid ${INK}`,
          padding: "50px 58px",
          color: INK,
          overflow: "hidden",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18, fontFamily: "Display", fontWeight: 900, fontSize: 44 }}>
          <Mark px={76} />
          Huddle
        </div>
        <div style={{ display: "flex", flexDirection: "column", marginTop: 46, fontFamily: "Display", fontWeight: 900, fontSize: 84, lineHeight: 1 }}>
          <span>Plan it together.</span>
          <span
            style={{
              display: "flex",
              alignSelf: "flex-start",
              marginTop: 14,
              padding: "0 12px",
              background: YELLOW,
              boxShadow: `8px 8px 0 ${INK}`,
            }}
          >
            Burn the chat.
          </span>
        </div>
        <div style={{ display: "flex", marginTop: "auto", fontFamily: "Body", fontSize: 30 }}>
          Turn the group chat into one plan. No app, no sign-up.
        </div>
        <div style={{ position: "absolute", right: -50, bottom: -70, display: "flex", transform: "rotate(-8deg)" }}>
          <Mark px={290} stroke={4} />
        </div>
      </div>
    ),
    { ...size, ...(fonts.length ? { fonts } : {}) },
  );
}
