import { createHash } from "node:crypto";
import { AI_FAILED_STATUS } from "@/lib/aiTypes";
import { z } from "zod";
import { EXPLANATION_MAX_CHARS, LISTEN_LANGUAGES } from "@/lib/config";
import { ElevenLabsError, isElevenLabsConfigured, speak } from "@/lib/elevenlabs";
import { latexToSpeakable, translateForListening } from "@/lib/explanationAI";
import { getExplanation } from "@/lib/explanations";
import { query } from "@/lib/db";

const codes = LISTEN_LANGUAGES.map((l) => l.code) as [string, ...string[]];

const Body = z
  .object({
    explanationId: z.string().optional(),
    text: z.string().trim().min(1).max(EXPLANATION_MAX_CHARS).optional(),
    language: z.enum(codes).default("en"),
  })
  .refine((b) => b.explanationId || b.text, { error: "Send explanationId or text." });

// Same explanation + language → same audio. Keeps Listen instant and saves credits in a demo.
// (This is generated speech from a stock voice, not a student's recording.)
const cache = new Map<string, ArrayBuffer>();
const CACHE_MAX = 100;

// POST /api/tts  { text | explanationId, language } -> audio/mpeg
// Non-English: Gemini translates first, then ElevenLabs reads it with a stock voice.
export async function POST(request: Request) {
  if (!isElevenLabsConfigured()) {
    return Response.json({ error: "Listen is off right now." }, { status: AI_FAILED_STATUS });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Send JSON." }, { status: 400 });
  }
  const parsed = Body.safeParse(body);
  if (!parsed.success) return Response.json({ error: "Invalid request." }, { status: 400 });
  const { explanationId, language } = parsed.data;

  let text = parsed.data.text ?? "";
  if (explanationId) {
    const e = await getExplanation(explanationId);
    if (!e || e.status === "hidden") return Response.json({ error: "Explanation not found." }, { status: 404 });
    const [row] = await query<{ text: string }>("SELECT text FROM explanations WHERE id = $1", [explanationId]);
    text = row.text;
  }

  const key = `${language}:${createHash("sha1").update(text).digest("hex")}`;
  let audio = cache.get(key);

  if (!audio) {
    // What gets read aloud: translated (Spanish), or math rewritten in words (English with LaTeX).
    let spoken = text;
    const hasMath = /\\\(|\\\[/.test(text);
    if (language !== "en" || hasMath) {
      try {
        spoken = await translateForListening(text, language);
      } catch (err) {
        console.warn("[tts] translation failed:", err instanceof Error ? err.message : err);
        if (language !== "en") {
          return Response.json({ error: "Couldn't translate this right now. Try again." }, { status: AI_FAILED_STATUS });
        }
        spoken = latexToSpeakable(text);
      }
    }

    try {
      audio = await speak(spoken, language === "en" ? undefined : language);
    } catch (err) {
      const status = err instanceof ElevenLabsError && err.status === 503 ? 503 : 502;
      return Response.json({ error: "Couldn't play this right now. Try again." }, { status });
    }
    if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!);
    cache.set(key, audio);
  }

  return new Response(audio, {
    headers: { "Content-Type": "audio/mpeg", "Cache-Control": "private, max-age=3600" },
  });
}
