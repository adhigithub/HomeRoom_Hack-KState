import { z } from "zod";
import { AI_FAILED_STATUS, aiFailureReason } from "@/lib/aiTypes";
import { VOICE_MAX_BYTES } from "@/lib/config";
import { askCoach, COACH_HISTORY_MAX, COACH_QUESTION_MAX } from "@/lib/coach";
import { ElevenLabsError, isElevenLabsConfigured, transcribe } from "@/lib/elevenlabs";
import { getSkill, getStudentUnit, isUuid, listExplanations } from "@/lib/explanations";

const Turn = z.object({ role: z.enum(["student", "coach"]), text: z.string().trim().min(1).max(800) });
const Body = z.object({
  studentId: z.string(),
  skillId: z.string(),
  question: z.string().trim().min(1).max(COACH_QUESTION_MAX),
  history: z.array(Turn).max(20).default([]),
});

const bad = (error: string, status = 400) => Response.json({ error }, { status });

// POST /api/coach
//   JSON:      { studentId, skillId, question, history? }
//   multipart: audio (≤ 60 s), studentId, skillId, history? (JSON string)  → ElevenLabs Scribe first
// -> { question, reply, spoken, explanation: { id, authorName } | null }
// The spoken reply is voiced by the client through /api/tts (ElevenLabs, stock voice).
// Audio is held in memory for this request only and never stored (§10).
export async function POST(request: Request) {
  let raw: Record<string, unknown>;
  let audio: Blob | null = null;

  if ((request.headers.get("content-type") ?? "").startsWith("multipart/form-data")) {
    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      return bad("Send the recording as multipart form data.");
    }
    const file = form.get("audio");
    if (!(file instanceof Blob) || file.size === 0) return bad("No recording received. Try again.");
    if (file.size > VOICE_MAX_BYTES) return bad("That recording is too long. Keep it under 60 seconds.", 413);
    audio = file;
    let history: unknown = [];
    try {
      history = JSON.parse(String(form.get("history") ?? "[]"));
    } catch {
      history = [];
    }
    raw = {
      studentId: String(form.get("studentId") ?? ""),
      skillId: String(form.get("skillId") ?? ""),
      question: "(voice)",
      history,
    };
  } else {
    try {
      raw = await request.json();
    } catch {
      return bad("Send JSON.");
    }
  }

  const parsed = Body.safeParse(raw);
  if (!parsed.success) return bad("Invalid request.");
  const { studentId, skillId, history } = parsed.data;
  let question = parsed.data.question;

  const skill = await getSkill(skillId);
  if (!skill) return bad("Skill not found.", 404);
  if (!isUuid(studentId) || (await getStudentUnit(studentId)) !== skill.unitId) {
    return bad("Join this unit first.", 403);
  }

  if (audio) {
    if (!isElevenLabsConfigured()) return bad("Voice is off right now. Type your question instead.", 503);
    try {
      const ext = audio.type.includes("mp4") ? "m4a" : audio.type.includes("ogg") ? "ogg" : "webm";
      question = (await transcribe(audio, `question.${ext}`)).slice(0, COACH_QUESTION_MAX);
    } catch (err) {
      const status = err instanceof ElevenLabsError && err.status === 503 ? 503 : 502;
      return bad("Couldn't hear that. Try again, or type your question.", status);
    }
    if (question.replace(/\W/g, "").length < 3) {
      return bad("We couldn't hear a question. Hold the button and speak close to the phone.", 422);
    }
  }

  // Same explanations the student sees on the Learn step: live, not their own, best-ranked first.
  const sources = (await listExplanations(skillId, { viewer: { studentId }, pbm: true }))
    .filter((e) => e.status === "live" && e.authorStudentId !== studentId)
    .slice(0, 3)
    .map((e) => ({ id: e.id, authorName: e.authorName, text: e.text }));

  try {
    const r = await askCoach({
      topic: skill.topic,
      skill: skill.name,
      sources,
      history: history.slice(-COACH_HISTORY_MAX),
      question,
    });
    const pointed = sources.find((s) => s.id === r.explanationId);
    return Response.json({
      question,
      reply: r.reply,
      spoken: r.spoken,
      explanation: pointed ? { id: pointed.id, authorName: pointed.authorName } : null,
    });
  } catch (err) {
    console.warn("[coach] failed:", err instanceof Error ? err.message : err);
    return Response.json(
      { question, error: "The coach is busy right now. Try the classmate explanations above.", reason: aiFailureReason(err).reason },
      { status: AI_FAILED_STATUS },
    );
  }
}
