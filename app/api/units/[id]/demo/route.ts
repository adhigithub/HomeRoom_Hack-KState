import { z } from "zod";
import { AI_FAILED_STATUS, aiFailureReason } from "@/lib/aiTypes";
import { query } from "@/lib/db";
import { addDemoData, removeDemoData } from "@/lib/demo";

// POST /api/units/:id/demo   -> add (or replace) demo classmates and their explanations
// DELETE /api/units/:id/demo -> remove them and everything they made

async function findUnit(ctx: RouteContext<"/api/units/[id]/demo">) {
  const { id } = await ctx.params;
  if (!z.uuid().safeParse(id).success) return null;
  const [unit] = await query<{ id: string }>("SELECT id FROM units WHERE id = $1", [id]);
  return unit?.id ?? null;
}

export async function POST(_request: Request, ctx: RouteContext<"/api/units/[id]/demo">) {
  const unitId = await findUnit(ctx);
  if (!unitId) return Response.json({ error: "Unit not found." }, { status: 404 });
  try {
    return Response.json(await addDemoData(unitId), { status: 201 });
  } catch (err) {
    console.error("[demo] add failed:", err);
    const { reason, hint } = aiFailureReason(err);
    return Response.json({ error: `Couldn't simulate AI students. ${hint}`, reason }, { status: AI_FAILED_STATUS });
  }
}

export async function DELETE(_request: Request, ctx: RouteContext<"/api/units/[id]/demo">) {
  const unitId = await findUnit(ctx);
  if (!unitId) return Response.json({ error: "Unit not found." }, { status: 404 });
  return Response.json({ removed: await removeDemoData(unitId) });
}
