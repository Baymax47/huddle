import { NextResponse } from "next/server";

export function fail(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

/** Trim a user-supplied value to a single-line string of at most `max` characters. */
export function clean(value: unknown, max: number): string {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

export async function readJson(req: Request): Promise<Record<string, unknown>> {
  try {
    const body = await req.json();
    return body && typeof body === "object" ? body : {};
  } catch {
    return {};
  }
}
