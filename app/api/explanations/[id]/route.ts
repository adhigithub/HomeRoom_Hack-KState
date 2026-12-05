import { z } from "zod";
import { recomputeQuietly } from "@/lib/creditStore";
import { getExplanation, getSkill, setExplanationStatus } from "@/lib/explanations";

const Body = z.object({
  status: z.enum(["live", "flagged", "hidden"]),
  reason: z.string().trim().max(300).optional(),
});

// PATCH /api/explanations/:id  { status: live|flagged|hidden, reason? }
// Teacher review: approve a Learner's explanation, flag it, or hide it (§5.5).
export async function PATCH(request: Request, ctx: RouteContext<"/api/explanations/[id]">) {
  const { id } = await ctx.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Send JSON." }, { status: 400 });
  }
  const parsed = Body.safeParse(body);
  if (!parsed.success) return Response.json({ error: "Invalid status." }, { status: 400 });

  const ok = await setExplanationStatus(id, parsed.data.status, parsed.data.reason ?? null).catch(
    () => false,
  );
  if (!ok) return Response.json({ error: "Explanation not found." }, { status: 404 });

  // A flag or approval changes who earns credit and who keeps their level (§5.3).
  const explanation = await getExplanation(id);
  const skill = explanation ? await getSkill(explanation.skill_id) : null;
  if (skill) await recomputeQuietly(skill.unitId);

  return Response.json({ ok: true });
}
