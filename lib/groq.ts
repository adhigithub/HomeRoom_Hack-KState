import "server-only";
import { z } from "zod";
import { GROQ_API, GROQ_MODEL, AI_TIMEOUT_MS } from "./config";
import { AIError, type JsonOptions } from "./aiTypes";

// Groq (OpenAI-compatible REST, no SDK). Checked against the docs on 2026-12-05:
// strict json_schema needs every property required, additionalProperties false, and
// no length/range keywords. zod still checks those after the reply (and we retry once).

const DROP = new Set(["$schema", "minLength", "maxLength", "pattern", "format", "minimum", "maximum", "minItems", "maxItems"]);

export function toStrictSchema(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(toStrictSchema);
  if (!node || typeof node !== "object") return node;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(node)) if (!DROP.has(k)) out[k] = toStrictSchema(v);
  if (out.type === "object" && out.properties && typeof out.properties === "object") {
    out.required = Object.keys(out.properties);
    out.additionalProperties = false;
  }
  return out;
}

export async function generateGroqJson<T>(schema: z.ZodType<T>, prompt: string, opts: JsonOptions = {}): Promise<T> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw new AIError("GROQ_API_KEY is not set. Add it to .env.local.");
  const jsonSchema = toStrictSchema(z.toJSONSchema(schema));
  let lastProblem = "";

  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await fetch(`${GROQ_API}/chat/completions`, {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: GROQ_MODEL,
          messages: [
            ...(opts.system ? [{ role: "system", content: opts.system }] : []),
            {
              role: "user",
              content:
                attempt === 1
                  ? prompt
                  : `${prompt}\n\nYour previous reply was rejected: ${lastProblem}\nReturn corrected JSON only.`,
            },
          ],
          temperature: opts.temperature ?? 0.7,
          reasoning_effort: opts.thinking ?? "low",
          include_reasoning: false,
          // Reasoning tokens count here too; a unit needs room for both.
          max_completion_tokens: 16_384,
          response_format: { type: "json_schema", json_schema: { name: "reply", strict: true, schema: jsonSchema } },
        }),
        signal: AbortSignal.timeout(AI_TIMEOUT_MS),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        lastProblem = `${res.status} ${JSON.stringify(data?.error ?? data).slice(0, 300)}`;
        // Bad key or rate limit: a second try right away won't help.
        if (res.status === 401 || res.status === 429) break;
        console.warn(`[groq] attempt ${attempt} failed: ${lastProblem}`);
        continue;
      }
      const text: string | undefined = data?.choices?.[0]?.message?.content;
      if (!text) {
        lastProblem = "empty reply";
        continue;
      }
      const parsed = schema.safeParse(JSON.parse(text));
      if (parsed.success) return parsed.data;
      lastProblem = z.prettifyError(parsed.error).slice(0, 1500);
    } catch (err) {
      lastProblem = err instanceof Error ? err.message : String(err);
    }
    console.warn(`[groq] attempt ${attempt} failed: ${lastProblem}`);
  }
  console.warn(`[groq] gave up: ${lastProblem}`);
  throw new AIError(`Groq did not return valid JSON: ${lastProblem}`);
}
