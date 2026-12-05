import "server-only";
import {
  ELEVENLABS_API,
  ELEVENLABS_DEFAULT_VOICE_ID,
  ELEVENLABS_STT_MODEL,
  ELEVENLABS_TTS_FORMAT,
  ELEVENLABS_TTS_MODEL,
} from "./config";

// ElevenLabs REST calls (no SDK). Keys stay on the server.
// Privacy (HomeRoom.md §10): student audio is passed through in memory and never stored;
// Listen uses a stock voice only, never a student's voice.

export class ElevenLabsError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
  }
}

export const isElevenLabsConfigured = () => Boolean(process.env.ELEVENLABS_API_KEY);

function apiKey(): string {
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) throw new ElevenLabsError("ELEVENLABS_API_KEY is not set. Add it to .env.local.", 503);
  return key;
}

async function failure(res: Response, what: string): Promise<ElevenLabsError> {
  const body = await res.text().catch(() => "");
  console.error(`[elevenlabs] ${what} failed: ${res.status} ${body.slice(0, 300)}`);
  return new ElevenLabsError(`${what} failed (${res.status}).`, res.status);
}

/** Speech to text (Scribe). Returns the transcript. */
export async function transcribe(audio: Blob, filename: string): Promise<string> {
  const form = new FormData();
  form.append("file", audio, filename);
  form.append("model_id", ELEVENLABS_STT_MODEL);
  form.append("tag_audio_events", "false"); // no "(laughs)" in explanations
  form.append("diarize", "false");

  // Note: enable_logging=false ("zero retention") is enterprise-only, so ElevenLabs keeps its
  // normal request logs. HomeRoom itself never stores the audio.
  const res = await fetch(`${ELEVENLABS_API}/speech-to-text`, {
    method: "POST",
    headers: { "xi-api-key": apiKey() },
    body: form,
    signal: AbortSignal.timeout(45_000),
  });
  if (!res.ok) throw await failure(res, "Transcription");
  const data = (await res.json()) as { text?: string };
  return (data.text ?? "").trim();
}

/** Text to speech with a stock voice. Returns MP3 bytes. */
export async function speak(text: string, languageCode?: string): Promise<ArrayBuffer> {
  const voiceId = process.env.ELEVENLABS_VOICE_ID || ELEVENLABS_DEFAULT_VOICE_ID;
  const res = await fetch(
    `${ELEVENLABS_API}/text-to-speech/${encodeURIComponent(voiceId)}?output_format=${ELEVENLABS_TTS_FORMAT}`,
    {
      method: "POST",
      headers: { "xi-api-key": apiKey(), "Content-Type": "application/json", Accept: "audio/mpeg" },
      body: JSON.stringify({
        text,
        model_id: ELEVENLABS_TTS_MODEL,
        ...(languageCode ? { language_code: languageCode } : {}),
      }),
      signal: AbortSignal.timeout(30_000),
    },
  );
  if (!res.ok) throw await failure(res, "Speech");
  return res.arrayBuffer();
}
