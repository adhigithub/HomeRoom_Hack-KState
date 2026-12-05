import "server-only";
import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import { z } from "zod";
import { GEMINI_MODEL, GEMINI_TIMEOUT_MS } from "./config";

// One client per server process (same hot-reload trick as lib/db.ts).
const globalForGemini = globalThis as unknown as { gemini?: GoogleGenAI };

function getClient(): GoogleGenAI {
  if (!globalForGemini.gemini) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) throw new Error("GEMINI_API_KEY is not set. Add it to .env.local.");
    globalForGemini.gemini = new GoogleGenAI({ apiKey });
  }
  return globalForGemini.gemini;
}

export class GeminiError extends Error {}

/**
 * Ask Gemini for JSON matching `schema`. Validates the reply with zod and
 * retries once on bad output (HomeRoom.md §8). Throws GeminiError if both fail.
 */
export async function generateJson<T>(
  schema: z.ZodType<T>,
  prompt: string,
  opts: { system?: string; temperature?: number; thinking?: ThinkingLevel } = {},
): Promise<T> {
  const jsonSchema = z.toJSONSchema(schema);
  let lastProblem = "";

  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await getClient().models.generateContent({
        model: GEMINI_MODEL,
        contents:
          attempt === 1
            ? prompt
            : `${prompt}\n\nYour previous reply was rejected: ${lastProblem}\nReturn corrected JSON only.`,
        config: {
          systemInstruction: opts.system,
          temperature: opts.temperature ?? 0.7,
          responseMimeType: "application/json",
          httpOptions: { timeout: GEMINI_TIMEOUT_MS },
          responseJsonSchema: jsonSchema,
          ...(opts.thinking ? { thinkingConfig: { thinkingLevel: opts.thinking } } : {}),
        },
      });

      const text = res.text;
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
    console.warn(`[gemini] attempt ${attempt} failed: ${lastProblem}`);
  }

  throw new GeminiError(`Gemini did not return valid JSON: ${lastProblem}`);
}
