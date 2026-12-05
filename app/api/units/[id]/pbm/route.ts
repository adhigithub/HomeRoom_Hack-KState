import { z } from "zod";
import { query } from "@/lib/db";
import { getPbmStats } from "@/lib/pbm";

// GET /api/units/:id/pbm -> PbmStats (polled by the teacher's PBM tracker)
export async function GET(_request: Request, ctx: RouteContext<"/api/units/[id]/pbm">) {
  const { id } = await ctx.params;
  if (!z.uuid().safeParse(id).success) return Response.json({ error: "Unit not found." }, { status: 404 });
  const [unit] = await query<{ id: string }>("SELECT id FROM units WHERE id = $1", [id]);
  if (!unit) return Response.json({ error: "Unit not found." }, { status: 404 });
  return Response.json(await getPbmStats(id), { headers: { "Cache-Control": "no-store" } });
}
