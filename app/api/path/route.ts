import { getStudentUnit, isUuid } from "@/lib/explanations";
import { getStudentPath } from "@/lib/path";

// GET /api/path?studentId= -> { studentName, preDone, postDone, skills: [{ id, name, pre, mode, done }] }
export async function GET(request: Request) {
  const studentId = new URL(request.url).searchParams.get("studentId") ?? "";
  if (!isUuid(studentId)) return Response.json({ error: "Join your class first." }, { status: 404 });

  const unitId = await getStudentUnit(studentId);
  const path = unitId ? await getStudentPath(studentId, unitId) : null;
  if (!path) return Response.json({ error: "Join your class first." }, { status: 404 });

  return Response.json(path, { headers: { "Cache-Control": "no-store" } });
}
