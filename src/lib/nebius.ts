const BASE = "https://api.tokenfactory.nebius.com/v1";

// Override with NEBIUS_MODEL. The rest are tried in order if a model is unavailable.
const MODELS = [
  process.env.NEBIUS_MODEL,
  "deepseek-ai/DeepSeek-V4.1-Flash-1017-fast",
  "Qwen/Qwen3-30B-A3B-Instruct-2507",
  "openai/gpt-oss-120b",
].filter(Boolean) as string[];

// Structured extraction needs a model that answers JSON without thinking out loud. Nemotron Lightning with
// reasoning off measured ~2.5s on a real chat vs 10-16s for Qwen, with the same fields; Qwen stays as backup.
const JSON_MODELS = [
  process.env.NEBIUS_JSON_MODEL,
  "nvidia/Nemotron-3_5-Lightning",
  "Qwen/Qwen3-30B-A3B-Instruct-2507",
  ...MODELS,
].filter(
  Boolean,
) as string[];

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

interface ChatOptions {
  json?: boolean;
  temperature?: number;
  maxTokens?: number;
}

// Extra request fields some models need: these "think" by default, which is slow and can eat the whole reply.
const EXTRA: Record<string, Record<string, unknown>> = {
  "nvidia/Nemotron-3_5-Lightning": { reasoning_effort: "none" },
};

let workingModel: string | null = null;

export async function chat(messages: ChatMessage[], opts: ChatOptions = {}): Promise<string> {
  const key = process.env.NEBIUS_API_KEY;
  if (!key) throw new Error("NEBIUS_API_KEY is not set.");

  const pool = opts.json ? JSON_MODELS : MODELS;
  const candidates = !opts.json && workingModel ? [workingModel, ...pool.filter((m) => m !== workingModel)] : [...new Set(pool)];
  let lastError = "";

  for (const model of candidates) {
    const res = await fetch(`${BASE}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        ...EXTRA[model],
        messages,
        temperature: opts.temperature ?? 0.2,
        max_tokens: opts.maxTokens ?? 2000,
        ...(opts.json ? { response_format: { type: "json_object" } } : {}),
      }),
    });

    if (res.ok) {
      const data = await res.json();
      const text = String(data.choices?.[0]?.message?.content ?? "");
      // A JSON call that came back empty or without an object (e.g. the model spent it all thinking): try the next model.
      if (opts.json && !text.replace(/<think>[\s\S]*?<\/think>/g, "").includes("{")) {
        lastError = `${model}: no JSON in reply`;
        console.error("[nebius]", lastError);
        continue;
      }
      if (!opts.json) workingModel = model;
      return text;
    }

    lastError = `${model}: ${res.status} ${(await res.text()).slice(0, 300)}`;
    console.error("[nebius]", lastError);
    // A bad key or no credit won't be fixed by another model; "no access to this model" will.
    if (res.status === 401 || res.status === 402) break;
  }
  throw new Error(`Nebius request failed. ${lastError}`);
}

/** Parse a JSON object out of a model reply, tolerating code fences or leading prose. */
export function parseJson<T>(text: string): T {
  const cleaned = text.replace(/<think>[\s\S]*?<\/think>/g, "").trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) return JSON.parse(cleaned.slice(start, end + 1)) as T;
    throw new Error("Model reply was not JSON.");
  }
}

/** Strip fences and thinking so only OpenUI Lang remains. */
export function cleanProgram(text: string): string {
  let t = text.replace(/<think>[\s\S]*?<\/think>/g, "").trim();
  const fence = t.match(/```(?:openui[-\w]*)?\s*\n([\s\S]*?)```/);
  if (fence) t = fence[1].trim();
  // Models sometimes write a sentence before the program: keep from the root line on.
  const start = t.search(/^root\s*=\s*Board\(/m);
  if (start > 0) t = t.slice(start);
  return t;
}

export async function listModels(): Promise<string[]> {
  const res = await fetch(`${BASE}/models`, { headers: { Authorization: `Bearer ${process.env.NEBIUS_API_KEY}` } });
  const data = await res.json();
  return (data.data ?? []).map((m: { id: string }) => m.id);
}
