import "server-only";
import type { z } from "zod";
import { generateGeminiJson } from "./gemini";
import { generateGroqJson } from "./groq";
import type { JsonOptions } from "./aiTypes";

export { AIError } from "./aiTypes";

// One entry point for missions, quizzes, checks, voice cleanup and translation.
// Groq when GROQ_API_KEY is set (or AI_PROVIDER=groq), otherwise Gemini.
export const aiProvider = (): "groq" | "gemini" =>
  process.env.AI_PROVIDER === "gemini" || process.env.AI_PROVIDER === "groq"
    ? process.env.AI_PROVIDER
    : process.env.GROQ_API_KEY
      ? "groq"
      : "gemini";

/** Ask the AI for JSON matching `schema`; validated with zod, retried once. Throws AIError. */
export function generateJson<T>(schema: z.ZodType<T>, prompt: string, opts: JsonOptions = {}): Promise<T> {
  return aiProvider() === "groq" ? generateGroqJson(schema, prompt, opts) : generateGeminiJson(schema, prompt, opts);
}
