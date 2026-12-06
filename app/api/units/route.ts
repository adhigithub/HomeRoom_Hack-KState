import { z } from "zod";
import { aiProvider } from "@/lib/ai";
import { AI_FAILED_STATUS, aiFailureReason } from "@/lib/aiTypes";
import { ARC_LENGTH_FALLBACK, matchesArcLength } from "@/lib/fallbackMission";
import { generateMission, type MissionOutput } from "@/lib/mission";
import { createUnit, type MissionSource } from "@/lib/units";

// POST /api/units — step 1: teacher creates a unit (HomeRoom.md §8).
// Body: { topic, grade, teacherName?, mission? }. teacherName defaults to "Teacher".
// mission: a Mentor's pick from the previous unit; the AI writes skills and quizzes for it.

const BodySchema = z.object({
  topic: z.string().trim().min(2, "Enter a topic.").max(120),
  grade: z.string().trim().min(1, "Enter a grade.").max(40),
  teacherName: z.string().trim().max(60).optional(),
  mission: z
    .object({
      title: z.string().trim().min(3).max(160),
      whoItHelps: z.string().trim().max(600),
      whyItMatters: z.string().trim().max(900),
      whyItMattersToYou: z.string().trim().max(600).optional(),
    })
    .optional(),
});

export async function POST(request: Request) {
  let body: z.infer<typeof BodySchema>;
  try {
    const parsed = BodySchema.safeParse(await request.json());
    if (!parsed.success) {
      return Response.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid request." },
        { status: 400 },
      );
    }
    body = parsed.data;
  } catch {
    return Response.json({ error: "Send JSON: { topic, grade }." }, { status: 400 });
  }

  let generated: MissionOutput;
  let source: MissionSource = aiProvider();
  try {
    generated = await generateMission(body.topic, body.grade, body.mission);
  } catch (err) {
    console.error("[units] mission generation failed:", err);
    if (body.mission || !matchesArcLength(body.topic)) {
      const { reason, hint } = aiFailureReason(err);
      return Response.json(
        { error: `Couldn't write a mission for that topic. ${hint}`, reason },
        { status: AI_FAILED_STATUS },
      );
    }
    generated = ARC_LENGTH_FALLBACK;
    source = "fallback";
  }

  try {
    const unit = await createUnit(
      { teacherName: body.teacherName || "Teacher", topic: body.topic, grade: body.grade },
      generated,
      source,
    );
    return Response.json(unit, { status: 201 });
  } catch (err) {
    console.error("[units] save failed:", err);
    return Response.json({ error: "Couldn't save the unit. Try again." }, { status: 500 });
  }
}
