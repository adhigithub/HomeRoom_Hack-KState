// Shared by the AI providers (lib/groq.ts, lib/gemini.ts) and lib/ai.ts.
export type Thinking = "low" | "medium" | "high";
export type JsonOptions = { system?: string; temperature?: number; thinking?: Thinking };
export class AIError extends Error {}

// Why an AI call failed, in words a teacher can act on. Used by API routes, which answer
// with AI_FAILED_STATUS: the host (DigitalOcean) swaps any 502/503/504 body for its own
// error page, so the app's message would never reach the screen.
export const AI_FAILED_STATUS = 424;

export function aiFailureReason(err: unknown): { reason: string; hint: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (/\b429\b|rate limit/i.test(msg)) {
    return { reason: "rate_limit", hint: "The AI's usage limit is reached. Try again in a few minutes." };
  }
  if (/\b401\b|\b403\b|not set|api key/i.test(msg)) {
    return { reason: "auth", hint: "The AI key isn't working. Check the API key in the app's settings." };
  }
  if (/timeout|timed out|aborted/i.test(msg)) {
    return { reason: "timeout", hint: "The AI took too long. Try again." };
  }
  return { reason: "bad_reply", hint: "The AI's answer wasn't usable. Try again." };
}
