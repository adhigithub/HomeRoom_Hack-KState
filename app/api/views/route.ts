import { z } from "zod";
import { getExplanation, getSkill, getStudentUnit, recordView } from "@/lib/explanations";

const Body = z.object({ explanationId: z.string(), studentId: z.string() });

// POST /api/views  { explanationId, studentId } -> { ok }
// Logs that a student opened an explanation. The credit engine only counts
// opens before the student's post-quiz, so every open is kept with its time.
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Send JSON." }, { status: 400 });
  }
  const parsed = Body.safeParse(body);
  if (!parsed.success) return Response.json({ error: "Invalid request." }, { status: 400 });
  const { explanationId, studentId } = parsed.data;

  const explanation = await getExplanation(explanationId);
  if (!explanation || explanation.status === "hidden") {
    return Response.json({ error: "Explanation not found." }, { status: 404 });
  }
  const skill = await getSkill(explanation.skill_id);
  if (!skill || (await getStudentUnit(studentId)) !== skill.unitId) {
    return Response.json({ error: "Join this unit first." }, { status: 403 });
  }

  // Opening your own explanation isn't reading it.
  if (explanation.author_student_id !== studentId) {
    await recordView(explanationId, studentId);
  }
  return Response.json({ ok: true });
}
