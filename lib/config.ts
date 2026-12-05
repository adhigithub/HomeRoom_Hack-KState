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

// Gemini model for missions, quizzes, checks and translation.
// Override with GEMINI_MODEL in .env.local if this one is slow or unavailable.
export const GEMINI_MODEL = process.env.GEMINI_MODEL ?? "gemini-3.5-flash";
// Give up on a single Gemini call after this long (then retry once / fall back).
export const GEMINI_TIMEOUT_MS = 30_000;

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
