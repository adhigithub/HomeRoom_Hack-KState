import { z } from "zod";
import { acceptMission } from "@/lib/pbm";

// POST /api/mission { studentId } -> the student tapped "I understand" (PBM Vision).
const Body = z.object({ studentId: z.uuid() });

export async function POST(request: Request) {
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Send { studentId }." }, { status: 400 });
  if (!(await acceptMission(parsed.data.studentId))) return Response.json({ error: "Student not found." }, { status: 404 });
  return Response.json({ ok: true });
}
