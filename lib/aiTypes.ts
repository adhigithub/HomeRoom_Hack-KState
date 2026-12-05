// Shared by the AI providers (lib/groq.ts, lib/gemini.ts) and lib/ai.ts.
export type Thinking = "low" | "medium" | "high";
export type JsonOptions = { system?: string; temperature?: number; thinking?: Thinking };
export class AIError extends Error {}
