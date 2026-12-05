import { EXPLANATION_MAX_CHARS, EXPLANATION_MIN_CHARS, VOICE_MAX_BYTES } from "@/lib/config";
import { ElevenLabsError, isElevenLabsConfigured, transcribe } from "@/lib/elevenlabs";
import { cleanVoiceExplanation, type CheckResult } from "@/lib/explanationAI";
import {
  createExplanation,
  getExplanation,
  getLevel,
  getSkill,
  getStudentUnit,
  initialStatus,
  isUuid,
} from "@/lib/explanations";

const bad = (error: string, status = 400) => Response.json({ error }, { status });

// POST /api/explanations/voice   multipart: audio (≤ 60 s), skillId, authorStudentId, challengerOf?
//   -> { id, transcript, cleanedText, status, checkStatus, checkReason }
// ElevenLabs Scribe → Gemini cleanup + error check → saved as source='voice'.
// The audio is only held in memory for this request and never stored (§10).
export async function POST(request: Request) {
  if (!isElevenLabsConfigured()) {
    return bad("Voice explanations are off right now. Type your explanation instead.", 503);
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return bad("Send the recording as multipart form data.");
  }
  const audio = form.get("audio");
  const skillId = String(form.get("skillId") ?? "");
  const studentId = String(form.get("authorStudentId") ?? "");
  const challengerOf = form.get("challengerOf") ? String(form.get("challengerOf")) : null;

  if (!(audio instanceof Blob) || audio.size === 0) return bad("No recording received. Try again.");
  if (audio.size > VOICE_MAX_BYTES) return bad("That recording is too long. Keep it under 60 seconds.", 413);
  if (audio.type && !/^(audio|video)\//.test(audio.type)) return bad("That isn't an audio recording.");

  const skill = await getSkill(skillId);
  if (!skill) return bad("Skill not found.", 404);
  if (!isUuid(studentId) || (await getStudentUnit(studentId)) !== skill.unitId) {
    return bad("Join this unit first.", 403);
  }
  if (challengerOf) {
    const target = await getExplanation(challengerOf);
    if (!target || target.skill_id !== skill.skillId) return bad("That explanation is gone.", 404);
    if (target.author_student_id === studentId) return bad("You can't challenge your own explanation.");
  }

  // 1. Speech to text.
  let transcript: string;
  try {
    const ext = audio.type.includes("mp4") ? "m4a" : audio.type.includes("ogg") ? "ogg" : "webm";
    transcript = await transcribe(audio, `explanation.${ext}`);
  } catch (err) {
    const status = err instanceof ElevenLabsError && err.status === 503 ? 503 : 502;
    return bad("Couldn't turn that recording into text. Try again, or type it.", status);
  }
  if (transcript.replace(/\W/g, "").length < 10) {
    return bad("We couldn't hear an explanation. Hold the button, speak close to the phone, and try again.", 422);
  }

  // 2. Clean up into a written explanation + error check. If Gemini is down, keep the raw transcript.
  let cleanedText = transcript;
  let check: CheckResult = { status: "ok", reason: null };
  try {
    const r = await cleanVoiceExplanation({ topic: skill.topic, skill: skill.name, transcript });
    if (r.cleanedText) cleanedText = r.cleanedText;
    check = { status: r.status, reason: r.reason };
  } catch (err) {
    console.warn("[voice] cleanup skipped:", err instanceof Error ? err.message : err);
  }
  cleanedText = cleanedText.slice(0, EXPLANATION_MAX_CHARS);
  if (cleanedText.length < EXPLANATION_MIN_CHARS) {
    return bad("That was a bit short. Say the key idea in a full sentence or two.", 422);
  }

  // 3. Save. Same rules as typed: possible errors and Learners wait for the teacher.
  const level = await getLevel(studentId, skill.skillId);
  const status = initialStatus({ isTeacher: false, level, checkStatus: check.status });
  const id = await createExplanation({
    skillId: skill.skillId,
    authorStudentId: studentId,
    authorIsTeacher: false,
    text: cleanedText,
    source: "voice",
    status,
    checkStatus: check.status,
    checkReason: check.reason,
    challengerOf,
  });

  return Response.json(
    { id, transcript, cleanedText, status, checkStatus: check.status, checkReason: check.reason },
    { status: 201 },
  );
}
