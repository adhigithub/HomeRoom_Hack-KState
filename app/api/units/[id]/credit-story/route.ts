import { z } from "zod";
import { getCreditStory } from "@/lib/creditStory";

// GET /api/units/:id/credit-story -> { pbmOn, stories, leaders } for the "How credit works" panel.
export async function GET(_request: Request, ctx: RouteContext<"/api/units/[id]/credit-story">) {
  const { id } = await ctx.params;
  if (!z.uuid().safeParse(id).success) return Response.json({ error: "Unit not found." }, { status: 404 });
  const story = await getCreditStory(id);
  if (!story) return Response.json({ error: "Unit not found." }, { status: 404 });
  return Response.json(story, { headers: { "Cache-Control": "no-store" } });
}
