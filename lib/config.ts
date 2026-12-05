// Single source for names, thresholds and tunables (see HomeRoom.md §16).

export const APP_NAME = "HomeRoom";

// Join codes: uppercase, no look-alike characters (0/O, 1/I/L).
export const JOIN_CODE_LENGTH = 6;
export const JOIN_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export const DISPLAY_NAME_MAX = 30;

// Live roster and other "real-time" screens poll at this interval.
export const POLL_INTERVAL_MS = 2000;

// Explanations (step 4).
export const EXPLANATION_MIN_CHARS = 20;
export const EXPLANATION_MAX_CHARS = 1200;

// Level thresholds (§5.3). Demo design choices.
export const MASTERY_SCORE = 0.8;
export const EXPLAINER_MIN_CREDITS = 3;
export const MENTOR_MIN_CREDITS = 10;
// Mentor's credit bar scales with class size (students who took both quizzes) so a small
// class can reach it: half a credit per student, at least 1, at most MENTOR_MIN_CREDITS (10 in a class of 20+).
export const MENTOR_CREDITS_PER_STUDENT = 0.5;
export const mentorMinCredits = (classSize: number) =>
  Math.min(MENTOR_MIN_CREDITS, Math.max(1, classSize * MENTOR_CREDITS_PER_STUDENT));

// AI for missions, quizzes, checks and translation (see lib/ai.ts for the switch).
// Groq is used when GROQ_API_KEY is set; Gemini otherwise. Override models in .env.local.
// Groq: gpt-oss-120b (strict JSON, docs 2026-12-05). gpt-oss-20b is faster but drops LaTeX
// backslashes and got quiz math wrong in our tests.
export const GROQ_API = "https://api.groq.com/openai/v1";
export const GROQ_MODEL = process.env.GROQ_MODEL ?? "openai/gpt-oss-120b";
export const GEMINI_MODEL = process.env.GEMINI_MODEL ?? "gemini-3.5-flash";
// Give up on a single AI call after this long (then retry once / fall back).
export const AI_TIMEOUT_MS = 30_000;

// ElevenLabs (voice in + Listen). Checked against the docs on 2026-12-05.
export const ELEVENLABS_API = "https://api.elevenlabs.io/v1";
export const ELEVENLABS_STT_MODEL = "scribe_v3";
// Fast, cheap, and speaks Spanish (and ~30 other languages).
export const ELEVENLABS_TTS_MODEL = "eleven_flash_v2_5";
// Stock voice "George" (the docs' example voice). Override with ELEVENLABS_VOICE_ID.
export const ELEVENLABS_DEFAULT_VOICE_ID = "JBFqnCBsd6RMkjVDRZzb";
export const ELEVENLABS_TTS_FORMAT = "mp3_44100_128";

// Voice explanations: hold to talk, up to 60 s. Audio is never stored.
export const VOICE_MAX_SECONDS = 60;
export const VOICE_MAX_BYTES = 4 * 1024 * 1024;

// "Listen" languages. Non-English text is translated by Gemini first.
export const LISTEN_LANGUAGES = [
  { code: "en", label: "Listen" },
  { code: "es", label: "Listen in Spanish" },
] as const;
export type ListenLanguage = (typeof LISTEN_LANGUAGES)[number]["code"];

// Public URL used in QR codes.
export const PUBLIC_APP_URL =
  process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
