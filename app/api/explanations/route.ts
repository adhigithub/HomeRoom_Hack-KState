import { z } from "zod";
import { EXPLANATION_MAX_CHARS, EXPLANATION_MIN_CHARS } from "@/lib/config";
import {
  createExplanation,
  getExplanation,
  getLevel,
  getSkill,
  getStudentUnit,
  isUuid,
  listExplanations,
} from "@/lib/explanations";

const bad = (error: string, status = 400) => Response.json({ error }, { status });

// GET /api/explanations?skillId=&pbm=on|off&studentId=   (or &viewer=teacher)
export async function GET(request: Request) {
  const url = new URL(request.url);
  const skillId = url.searchParams.get("skillId") ?? "";
  const pbm = url.searchParams.get("pbm") !== "off";
  const studentId = url.searchParams.get("studentId");
  const asTeacher = url.searchParams.get("viewer") === "teacher";

  const skill = await getSkill(skillId);
  if (!skill) return bad("Skill not found.", 404);

  if (!asTeacher) {
    if (!studentId || (await getStudentUnit(studentId)) !== skill.unitId) {
      return bad("Join this unit first.", 403);
    }
  }

  const list = await listExplanations(skill.skillId, {
    viewer: asTeacher ? "teacher" : { studentId: studentId! },
    pbm,
  });
  return Response.json(list, { headers: { "Cache-Control": "no-store" } });
}

const PostBody = z
  .object({
    skillId: z.string(),
    authorStudentId: z.string().optional(),
    authorIsTeacher: z.boolean().optional(),
    text: z
      .string({ error: "Write your explanation." })
      .transform((s) => s.trim())
      .pipe(
        z
          .string()
          .min(EXPLANATION_MIN_CHARS, "Add a little more: explain it in a full sentence or two.")
          .max(EXPLANATION_MAX_CHARS, `Keep it under ${EXPLANATION_MAX_CHARS} characters.`),
      ),
    challengerOf: z.string().optional(),
  })
  .refine((b) => b.authorIsTeacher || b.authorStudentId, { error: "Join this unit first." });

// POST /api/explanations  { skillId, authorStudentId?, authorIsTeacher?, text, challengerOf? }
//   -> { id, status, checkStatus, checkReason }
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return bad("Send JSON.");
  }
  const parsed = PostBody.safeParse(body);
  if (!parsed.success) return bad(parsed.error.issues[0]?.message ?? "Invalid request.");
  const b = parsed.data;

  const skill = await getSkill(b.skillId);
  if (!skill) return bad("Skill not found.", 404);

  const isTeacher = Boolean(b.authorIsTeacher);
  const studentId = isTeacher ? null : (b.authorStudentId ?? null);
  if (studentId && (!isUuid(studentId) || (await getStudentUnit(studentId)) !== skill.unitId)) {
    return bad("Join this unit first.", 403);
  }

  if (b.challengerOf) {
    const target = await getExplanation(b.challengerOf);
    if (!target || target.skill_id !== skill.skillId) return bad("That explanation is gone.", 404);
    if (studentId && target.author_student_id === studentId) {
      return bad("You can't challenge your own explanation. Edit it by posting a new one.");
    }
  }

  // Earned decision rights (§5.3): Learners' explanations wait for the teacher;
  // Explainers' and Mentors' go live right away. The teacher's always go live.
  const level = studentId ? await getLevel(studentId, skill.skillId) : null;
  const status = isTeacher || level !== "learner" ? "live" : "pending";

  // Gemini error check plugs in here (plan step 5). Until then everything passes.
  const checkStatus = "ok" as const;
  const checkReason = null;

  const id = await createExplanation({
    skillId: skill.skillId,
    authorStudentId: studentId,
    authorIsTeacher: isTeacher,
    text: b.text,
    source: "typed",
    status,
    checkStatus,
    checkReason,
    challengerOf: b.challengerOf ?? null,
  });

  return Response.json({ id, status, checkStatus, checkReason }, { status: 201 });
}
