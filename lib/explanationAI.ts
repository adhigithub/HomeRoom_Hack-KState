import "server-only";
import { ThinkingLevel } from "@google/genai";
import { z } from "zod";
import { generateJson } from "./gemini";

// Gemini helpers for the explanation board (HomeRoom.md §9):
// error check, voice-transcript cleanup, and translation for "Listen in Spanish".
// Gemini only suggests; the teacher decides (§5.5).

const SYSTEM = `You help run HomeRoom, a classroom app where students explain ideas to classmates.
Be calm, plain and brief. No emojis. Write math as LaTeX inside \\( ... \\); never use $ for math.`;

export type CheckResult = { status: "ok" | "possible_error"; reason: string | null };

const CheckSchema = z.object({
  status: z.enum(["ok", "possible_error"]),
  reason: z.string().trim().max(200),
});

const checkRules = `Decide if the explanation contains a factual or mathematical error about the skill.
Only flag real errors that would teach a classmate something wrong (for example "use \\( \\sqrt{1 + f'(x)} \\)"
when the derivative must be squared). Do not flag style, informality, missing detail or spelling.
If there is an error, reason is one short sentence a student understands, e.g. "The derivative must be squared."
If there is no error, status is "ok" and reason is "".`;

/** Error check for a typed explanation. Never throws: if Gemini is down, the post goes through unchecked. */
export async function checkExplanation(input: {
  topic: string;
  skill: string;
  text: string;
}): Promise<CheckResult> {
  try {
    const r = await generateJson(
      CheckSchema,
      `Unit: ${input.topic}\nSkill: ${input.skill}\n\nStudent explanation:\n"""${input.text}"""\n\n${checkRules}`,
      { system: SYSTEM, temperature: 0.1, thinking: ThinkingLevel.LOW },
    );
    return r.status === "ok" ? { status: "ok", reason: null } : { status: r.status, reason: r.reason || null };
  } catch (err) {
    console.warn("[explanationAI] check skipped:", err instanceof Error ? err.message : err);
    return { status: "ok", reason: null };
  }
}

const VoiceSchema = z.object({
  cleaned_text: z.string().trim(),
  status: z.enum(["ok", "possible_error"]),
  reason: z.string().trim().max(200),
});

/**
 * Turn a spoken transcript into a clear written explanation (keeping the student's own
 * idea and voice), and run the error check in the same call.
 */
export async function cleanVoiceExplanation(input: {
  topic: string;
  skill: string;
  transcript: string;
}): Promise<{ cleanedText: string } & CheckResult> {
  const r = await generateJson(
    VoiceSchema,
    `Unit: ${input.topic}\nSkill: ${input.skill}\n\nA student spoke this explanation for classmates (speech-to-text transcript):
"""${input.transcript}"""

1. cleaned_text: rewrite it as a clear written explanation, 2 to 6 sentences.
   Keep the student's own idea, examples and order. Remove filler ("um", "like", repeats).
   Do not add new ideas or fix mistakes; if they said something wrong, keep it (the check below flags it).
   Write math as LaTeX inside \\( ... \\). If the transcript has no explanation in it, return "".
2. ${checkRules}`,
    { system: SYSTEM, temperature: 0.2, thinking: ThinkingLevel.LOW },
  );
  return {
    cleanedText: r.cleaned_text,
    status: r.status,
    reason: r.status === "ok" ? null : r.reason || null,
  };
}

const TranslateSchema = z.object({ text: z.string().trim().min(1) });

const LANGUAGE_NAMES: Record<string, string> = { en: "English", es: "Spanish" };

/**
 * Translate an explanation into spoken-friendly text for Listen.
 * Math is read out in words, since it will be spoken aloud.
 */
export async function translateForListening(text: string, languageCode: string): Promise<string> {
  const language = LANGUAGE_NAMES[languageCode] ?? languageCode;
  const r = await generateJson(
    TranslateSchema,
    `Write this classroom explanation in ${language} for a student to listen to
(translate it if it is in another language).
It will be read aloud, so write any math in words (for example "the square root of one plus f prime of x squared"),
not symbols or LaTeX. Keep the meaning exact and the tone friendly. Return only the translation in "text".

"""${text}"""`,
    { system: SYSTEM, temperature: 0.2, thinking: ThinkingLevel.LOW },
  );
  return r.text;
}

/** English Listen: read math aloud in words instead of LaTeX symbols. Cheap pass, no translation. */
export function latexToSpeakable(text: string): string {
  return text
    .replace(/\\\(|\\\)|\\\[|\\\]/g, " ")
    .replace(/\\sqrt\{([^}]*)\}/g, "the square root of $1")
    .replace(/\\int_\{?([^}\s^]+)\}?\^\{?([^}\s]+)\}?/g, "the integral from $1 to $2 of")
    .replace(/\\int/g, "the integral of")
    .replace(/\\t?frac\{([^}]*)\}\{([^}]*)\}/g, "$1 over $2")
    .replace(/\^\{?2\}?/g, " squared")
    .replace(/\^\{([^}]*)\}/g, " to the power $1")
    .replace(/\\,|\\;|\\!/g, " ")
    .replace(/\\left|\\right/g, "")
    .replace(/\\[a-zA-Z]+/g, " ")
    .replace(/[{}]/g, "")
    .replace(/\[|\]/g, " ")
    .replace(/([a-z])''\(([a-z])\)/gi, "$1 double prime of $2")
    .replace(/([a-z])'\(([a-z])\)/gi, "$1 prime of $2")
    .replace(/\s\+\s/g, " plus ")
    .replace(/\s=\s/g, " equals ")
    .replace(/\s+/g, " ")
    .replace(/\s+([.,])/g, "$1")
    .trim();
}
