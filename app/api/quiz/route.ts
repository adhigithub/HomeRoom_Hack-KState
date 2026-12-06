import { z } from "zod";
import { getQuizState, QuizInputError, submitQuiz } from "@/lib/quiz";

// Steps 3 + 5: pre/post quizzes.
//   GET  /api/quiz?studentId=&phase=pre|post
//        -> { status: "open", questions } | { status: "done", result } | { status: "locked", reason }
//   POST /api/quiz { studentId, phase, answers: [{ questionId, choiceIndex }] }
//        -> { result: { phase, correct, total, skills: [{ skillId, name, correct, total, score }] } }
// Whole quiz in one request (one score per skill) rather than one request per skill.

const PhaseSchema = z.enum(["pre", "post"], { error: "phase must be pre or post." });

export async function GET(request: Request) {
  const url = new URL(request.url);
  const parsed = z
    .object({ studentId: z.string().min(1, "Missing studentId."), phase: PhaseSchema })
    .safeParse({ studentId: url.searchParams.get("studentId"), phase: url.searchParams.get("phase") });
  if (!parsed.success) {
    return Response.json({ error: parsed.error.issues[0]?.message }, { status: 400 });
  }

  const state = await getQuizState(parsed.data.studentId, parsed.data.phase);
  if (!state) {
    return Response.json({ error: "We couldn't find you in this class. Join again." }, { status: 404 });
  }
  return Response.json(state);
}

const SubmitSchema = z.object({
  studentId: z.string().min(1, "Missing studentId."),
  phase: PhaseSchema,
  answers: z
    // choiceIndex -1 = "I don't know" (pre-quiz only); it counts as not correct.
    .array(z.object({ questionId: z.string(), choiceIndex: z.number().int().min(-1).max(3) }))
    .min(1, "Answer every question first.")
    .max(50),
}).refine((b) => b.phase === "pre" || b.answers.every((a) => a.choiceIndex >= 0), {
  message: "Pick an answer for every question.",
});

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Send JSON: { studentId, phase, answers }." }, { status: 400 });
  }
  const parsed = SubmitSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: parsed.error.issues[0]?.message }, { status: 400 });
  }

  try {
    const result = await submitQuiz(parsed.data.studentId, parsed.data.phase, parsed.data.answers);
    if (!result) {
      return Response.json({ error: "We couldn't find you in this class. Join again." }, { status: 404 });
    }
    return Response.json({ result }, { status: 201 });
  } catch (err) {
    if (err instanceof QuizInputError) {
      return Response.json({ error: err.message }, { status: 409 });
    }
    console.error("[quiz] submit failed:", err);
    return Response.json({ error: "Couldn't save your answers. Try again." }, { status: 500 });
  }
}
