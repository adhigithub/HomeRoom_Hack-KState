import { z } from "zod";
import { DISPLAY_NAME_MAX } from "@/lib/config";
import { query } from "@/lib/db";
import { normalizeJoinCode } from "@/lib/joinCode";

const JoinBody = z.object({
  joinCode: z.string({ error: "Enter the join code." }).transform(normalizeJoinCode).pipe(z.string().min(1, "Enter the join code.")),
  name: z
    .string({ error: "Enter your name." })
    .transform((s) => s.trim().replace(/\s+/g, " "))
    .pipe(
      z
        .string()
        .min(1, "Enter your name.")
        .max(DISPLAY_NAME_MAX, `Keep your name under ${DISPLAY_NAME_MAX} characters.`),
    ),
});

// POST /api/join  { joinCode, name } -> { studentId, unitId }
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Send JSON with joinCode and name." }, { status: 400 });
  }

  const parsed = JoinBody.safeParse(body);
  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message ?? "Invalid request.";
    return Response.json({ error: message }, { status: 400 });
  }
  const { joinCode, name } = parsed.data;

  const [unit] = await query<{ id: string }>(
    "SELECT id FROM units WHERE join_code = $1",
    [joinCode],
  );
  if (!unit) {
    return Response.json(
      { error: "Code not found. Check the code on the board." },
      { status: 404 },
    );
  }

  const [student] = await query<{ id: string }>(
    "INSERT INTO students (unit_id, display_name) VALUES ($1, $2) RETURNING id",
    [unit.id, name],
  );

  return Response.json({ studentId: student.id, unitId: unit.id }, { status: 201 });
}
