import { z } from "zod";
import { query } from "@/lib/db";

// GET /api/units/:id/roster -> [{ studentId, name, joinedAt }], oldest first
export async function GET(_request: Request, ctx: RouteContext<"/api/units/[id]/roster">) {
  const { id } = await ctx.params;
  if (!z.uuid().safeParse(id).success) {
    return Response.json({ error: "Unit not found." }, { status: 404 });
  }

  const [unit] = await query<{ id: string }>("SELECT id FROM units WHERE id = $1", [id]);
  if (!unit) {
    return Response.json({ error: "Unit not found." }, { status: 404 });
  }

  const rows = await query<{ studentId: string; name: string; joinedAt: Date }>(
    `SELECT id AS "studentId", display_name AS name, joined_at AS "joinedAt"
       FROM students
      WHERE unit_id = $1
      ORDER BY joined_at, id`,
    [id],
  );

  return Response.json(rows, { headers: { "Cache-Control": "no-store" } });
}
