"use client";

export type AlertSupport = "ok" | "ios-install" | "unsupported";
export type AlertState = "on" | "off" | "denied" | AlertSupport;

function isIos() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}
function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
}

/** Can this browser get alerts? iPhones only can once Huddle is added to the Home Screen. */
export function alertSupport(): AlertSupport {
  if (typeof window === "undefined") return "unsupported";
  const has = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  if (isIos() && !isStandalone()) return "ios-install";
  return has ? "ok" : "unsupported";
}

const flag = (huddleId: string) => `huddle:${huddleId}:alerts`;

async function registration() {
  return (await navigator.serviceWorker.getRegistration("/")) ?? navigator.serviceWorker.register("/sw.js");
}

export async function alertState(huddleId: string): Promise<AlertState> {
  const support = alertSupport();
  if (support !== "ok") return support;
  if (Notification.permission === "denied") return "denied";
  try {
    const reg = await registration();
    const sub = await reg.pushManager.getSubscription();
    return sub && localStorage.getItem(flag(huddleId)) === "1" ? "on" : "off";
  } catch {
    return "off";
  }
}

function keyBytes(base64: string): Uint8Array<ArrayBuffer> {
  const pad = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/** Ask permission, subscribe this device and tell the server. Throws a readable message on failure. */
export async function turnOnAlerts(huddleId: string, memberId: string): Promise<void> {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("Alerts are blocked for this site. Allow notifications in your browser settings.");
  const { key } = await (await fetch("/api/push/key")).json();
  if (!key) throw new Error("Alerts aren't set up on the server yet.");
  const reg = await registration();
  await navigator.serviceWorker.ready;
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) }));
  const res = await fetch(`/api/huddle/${huddleId}/subscribe`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ memberId, subscription: sub.toJSON() }),
  });
  if (!res.ok) throw new Error((await res.json()).error ?? "Couldn't turn on alerts.");
  localStorage.setItem(flag(huddleId), "1");
}

export async function turnOffAlerts(huddleId: string, memberId: string): Promise<void> {
  const reg = await registration();
  const sub = await reg.pushManager.getSubscription();
  if (sub) {
    await fetch(`/api/huddle/${huddleId}/subscribe`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ memberId, endpoint: sub.endpoint }),
    });
  }
  localStorage.removeItem(flag(huddleId));
}
