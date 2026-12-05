import { recomputeUnitCredit } from "@/lib/creditStore";

// POST /api/units/:id/credits?pbm=on|off  (HomeRoom.md §8, §5.4)
// Recomputes credit, rankings and levels for the unit. With ?pbm=, also saves
// the unit's PBM setting (the teacher's switch). Without it, uses the current one.
// -> { pbm, classAvgDelta, gains, credits, rankings, levels }

export async function POST(request: Request, ctx: RouteContext<"/api/units/[id]/credits">) {
  const { id } = await ctx.params;
  const raw = new URL(request.url).searchParams.get("pbm");
  if (raw !== null && raw !== "on" && raw !== "off") {
    return Response.json({ error: "pbm must be on or off." }, { status: 400 });
  }

  try {
    const result = await recomputeUnitCredit(id, raw === null ? undefined : raw === "on");
    if (!result) return Response.json({ error: "Unit not found." }, { status: 404 });
    return Response.json(result);
  } catch (err) {
    console.error("[credit] recompute failed:", err);
    return Response.json({ error: "Couldn't compute credit. Try again." }, { status: 500 });
  }
}
