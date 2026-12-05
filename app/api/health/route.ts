import { query } from "@/lib/db";

// Quick check that the app can reach Tiger Data.
export async function GET() {
  try {
    const [row] = await query<{ units: number; students: number }>(
      `SELECT (SELECT count(*)::int FROM units) AS units,
              (SELECT count(*)::int FROM students) AS students`,
    );
    return Response.json({ ok: true, ...row });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return Response.json({ ok: false, error: message }, { status: 500 });
  }
}
