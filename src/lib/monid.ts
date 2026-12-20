import { createHash } from "node:crypto";
import { db } from "./db";

const BASE = process.env.MONID_API_BASE_URL || "https://api.monid.ai";
export const MAX_PAID_RUNS_PER_HUDDLE = 6;
const MAX_PRICE_USD = 0.05;

async function call<T>(path: string, init: RequestInit = {}): Promise<{ status: number; body: T }> {
  const key = process.env.MONID_API_KEY;
  if (!key) throw new Error("MONID_API_KEY is not set.");
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
  });
  const text = await res.text();
  let body: unknown = text;
  try {
    body = JSON.parse(text);
  } catch {
    /* keep text */
  }
  return { status: res.status, body: body as T };
}

const hash = (v: unknown) => createHash("sha256").update(JSON.stringify(v)).digest("hex").slice(0, 32);

async function cached<T>(key: string, endpoint: string, fn: () => Promise<T>): Promise<{ value: T; hit: boolean }> {
  const sql = db();
  const rows = await sql`select response from monid_cache where key = ${key}`;
  if (rows.length) return { value: rows[0].response as T, hit: true };
  const value = await fn();
  await sql`insert into monid_cache (key, endpoint, response) values (${key}, ${endpoint}, ${JSON.stringify(value)}::jsonb)
            on conflict (key) do nothing`;
  return { value, hit: false };
}

export interface DiscoverResult {
  provider: string;
  providerName?: string;
  endpoint: string;
  description: string;
  score: number;
  tags?: string[];
  price?: { type: string; amount?: { value: number; currency: string } };
}

/** Free. Ranks Monid's whole catalog for the job. */
export async function discover(query: string, limit = 8): Promise<DiscoverResult[]> {
  const { value } = await cached(`discover:${hash([query, limit])}`, "discover", async () => {
    const { status, body } = await call<{ results?: DiscoverResult[] }>("/v1/discover", {
      method: "POST",
      body: JSON.stringify({ query, limit }),
    });
    if (status !== 200) throw new Error(`Monid discover ${status}: ${JSON.stringify(body).slice(0, 300)}`);
    return body.results ?? [];
  });
  return value;
}

export interface Inspection {
  provider: string;
  endpoint: string;
  description: string;
  summary?: string;
  input?: { pathParams?: unknown; queryParams?: unknown; body?: unknown; bodyType?: string };
  price?: { type: string; amount?: { value: number; currency: string }; flatFee?: { value: number } };
  notes?: string[];
}

/** Free. Full contract for one endpoint. */
export async function inspect(provider: string, endpoint: string): Promise<Inspection> {
  const { value } = await cached(`inspect:${provider}${endpoint}`, "inspect", async () => {
    const { status, body } = await call<Inspection>("/v1/inspect", {
      method: "POST",
      body: JSON.stringify({ provider, endpoint }),
    });
    if (status !== 200) throw new Error(`Monid inspect ${status}: ${JSON.stringify(body).slice(0, 300)}`);
    return body;
  });
  return value;
}

export function affordable(price?: DiscoverResult["price"]): boolean {
  if (!price?.amount) return true; // free or unpriced
  if (!["PER_CALL", "PER_RESULT"].includes(price.type)) return false;
  return price.amount.value <= MAX_PRICE_USD;
}

export async function paidRunsSoFar(huddleId: string): Promise<number> {
  const rows = await db()`select count(*)::int as n from monid_calls where huddle_id = ${huddleId} and not cached`;
  return rows[0].n as number;
}

interface RunResponse {
  runId?: string;
  status?: string;
  output?: unknown;
  price?: { amount?: { value: number } };
  billing?: { actualCost?: number; calculatedCost?: number };
  providerResponse?: { httpStatus?: number; error?: unknown };
  reason?: string;
}

/** Paid. Runs an endpoint, polls async runs, caches and logs the cost. */
export async function run(
  huddleId: string,
  provider: string,
  endpoint: string,
  input: Record<string, unknown>,
  listPrice = 0,
): Promise<{ output: unknown; cached: boolean; costUsd: number }> {
  const key = `run:${hash([provider, endpoint, input])}`;
  const sql = db();
  const hit = await sql`select response from monid_cache where key = ${key}`;
  if (hit.length) {
    await sql`insert into monid_calls (huddle_id, endpoint, cost_usd, cached) values (${huddleId}, ${provider + endpoint}, 0, true)`;
    return { output: hit[0].response, cached: true, costUsd: 0 };
  }

  if ((await paidRunsSoFar(huddleId)) >= MAX_PAID_RUNS_PER_HUDDLE) {
    throw new Error("Monid budget for this huddle is used up.");
  }

  let { status, body } = await call<RunResponse>("/v1/run", {
    method: "POST",
    body: JSON.stringify({ provider, endpoint, input }),
  });

  const deadline = Date.now() + 40_000;
  while (status === 202 || body?.status === "READY" || body?.status === "RUNNING") {
    if (!body.runId || Date.now() > deadline) throw new Error("Monid run took too long.");
    await new Promise((r) => setTimeout(r, 3000));
    ({ status, body } = await call<RunResponse>(`/v1/runs/${body.runId}`));
  }

  if (body?.status && body.status !== "COMPLETED") {
    throw new Error(`Monid run ${body.status}${body.reason ? `: ${body.reason}` : ""}`);
  }
  const provStatus = body?.providerResponse?.httpStatus;
  if (provStatus && provStatus >= 400) {
    throw new Error(`Monid provider returned ${provStatus}: ${JSON.stringify(body.providerResponse?.error).slice(0, 200)}`);
  }

  const micro = body?.billing?.actualCost ?? body?.billing?.calculatedCost;
  const costUsd = typeof micro === "number" ? micro / 1_000_000 : body?.price?.amount?.value ?? listPrice;
  const output = body?.output ?? null;

  await sql`insert into monid_cache (key, endpoint, response) values (${key}, ${provider + endpoint}, ${JSON.stringify(output)}::jsonb)
            on conflict (key) do nothing`;
  await sql`insert into monid_calls (huddle_id, endpoint, cost_usd, cached) values (${huddleId}, ${provider + endpoint}, ${costUsd}, false)`;
  return { output, cached: false, costUsd };
}
