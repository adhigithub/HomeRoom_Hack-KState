import { z } from "zod";
import { getResultsSummary } from "@/lib/resultsSummary";

// GET /api/units/:id/summary[?refresh=1] -> SummaryResponse (AI summary on the Results page)
export async function GET(request: Request, ctx: RouteContext<"/api/units/[id]/summary">) {
  const { id } = await ctx.params;
  if (!z.uuid().safeParse(id).success) return Response.json({ error: "Unit not found." }, { status: 404 });
  const force = new URL(request.url).searchParams.get("refresh") === "1";
  const out = await getResultsSummary(id, force);
  if (!out) return Response.json({ error: "Unit not found." }, { status: 404 });
  return Response.json(out, { headers: { "Cache-Control": "no-store" } });
}
