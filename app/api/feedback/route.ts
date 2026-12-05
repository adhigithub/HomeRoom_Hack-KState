import { z } from "zod";
import { getExplanation, getSkill, getStudentUnit } from "@/lib/explanations";
import { recordFeedback } from "@/lib/path";

const Body = z.object({ explanationId: z.string(), studentId: z.string(), helped: z.boolean() });

// POST /api/feedback  { explanationId, studentId, helped } -> { ok }
// "Got it" (helped: true) or "Still confused" (helped: false) after reading an explanation.
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Send JSON." }, { status: 400 });
  }
  const parsed = Body.safeParse(body);
  if (!parsed.success) return Response.json({ error: "Invalid request." }, { status: 400 });
  const { explanationId, studentId, helped } = parsed.data;

  const explanation = await getExplanation(explanationId);
  if (!explanation || explanation.status === "hidden") {
    return Response.json({ error: "Explanation not found." }, { status: 404 });
  }
  const skill = await getSkill(explanation.skill_id);
  if (!skill || (await getStudentUnit(studentId)) !== skill.unitId) {
    return Response.json({ error: "Join this unit first." }, { status: 403 });
  }
  if (explanation.author_student_id === studentId) {
    return Response.json({ error: "That's your own explanation." }, { status: 400 });
  }

  await recordFeedback(explanationId, studentId, helped);
  return Response.json({ ok: true });
}
