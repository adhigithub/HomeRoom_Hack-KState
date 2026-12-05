import { z } from "zod";
import { getMentorState, pickNextMission, PickError } from "@/lib/nextMission";

// GET /api/mentor?studentId=      -> { unitId, isMentor, alternatives, pick }
// POST /api/mentor { studentId, index } -> the Mentor's pick for the next mission

export async function GET(request: Request) {
  const studentId = new URL(request.url).searchParams.get("studentId") ?? "";
  if (!z.uuid().safeParse(studentId).success) return Response.json({ error: "Join your class first." }, { status: 404 });
  const state = await getMentorState(studentId);
  if (!state) return Response.json({ error: "Join your class first." }, { status: 404 });
  return Response.json(state, { headers: { "Cache-Control": "no-store" } });
}

const Body = z.object({ studentId: z.uuid(), index: z.number().int().min(0).max(9) });

export async function POST(request: Request) {
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Send { studentId, index }." }, { status: 400 });
  try {
    return Response.json(await pickNextMission(parsed.data.studentId, parsed.data.index));
  } catch (err) {
    if (err instanceof PickError) return Response.json({ error: err.message }, { status: err.status });
    console.error("[mentor] pick failed:", err);
    return Response.json({ error: "Couldn't save your pick. Try again." }, { status: 500 });
  }
}
