import "server-only";
import { getPool } from "./db";
import type { PoolClient } from "pg";
import {
  computeCredit,
  type CreditInput,
  type AttemptRow,
  type CreditResult,
  type ExplanationRow,
  type ViewRow,
} from "./credit";

// Runs the credit engine for one unit: load rows → computeCredit (pure) → save.
// Idempotent: credits, scores and levels for the unit are replaced each run.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Recompute credit for a unit. `pbm` overrides and saves the unit's PBM setting;
 * omit it to use the current one. Returns null if the unit doesn't exist.
 */
export async function recomputeUnitCredit(
  unitId: string,
  pbm?: boolean,
): Promise<CreditResult | null> {
  if (!UUID.test(unitId)) return null;
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    // One recompute per unit at a time (post-quiz submits can arrive together).
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`credit:${unitId}`]);

    const { rows: units } = await client.query<{ pbm_on: boolean }>(
      pbm === undefined
        ? "SELECT pbm_on FROM units WHERE id = $1"
        : "UPDATE units SET pbm_on = $2 WHERE id = $1 RETURNING pbm_on",
      pbm === undefined ? [unitId] : [unitId, pbm],
    );
    if (!units[0]) {
      await client.query("ROLLBACK");
      return null;
    }
    const pbmOn = units[0].pbm_on;

    const result = computeCredit(await loadCreditInput(client, unitId, pbmOn));

    await client.query("DELETE FROM credits WHERE unit_id = $1", [unitId]);
    if (result.credits.length) {
      await client.query(
        `INSERT INTO credits (unit_id, helper_student_id, learner_student_id, skill_id, amount)
         SELECT $1::uuid, * FROM unnest($2::uuid[], $3::uuid[], $4::uuid[], $5::numeric[])`,
        [
          unitId,
          result.credits.map((c) => c.helperStudentId),
          result.credits.map((c) => c.learnerStudentId),
          result.credits.map((c) => c.skillId),
          result.credits.map((c) => c.amount),
        ],
      );
    }

    await client.query("DELETE FROM explanation_scores WHERE unit_id = $1", [unitId]);
    if (result.rankings.length) {
      await client.query(
        `INSERT INTO explanation_scores (explanation_id, unit_id, rank, score, readers, lift_sum)
         SELECT e, $1::uuid, r, s, n, l
           FROM unnest($2::uuid[], $3::int[], $4::numeric[], $5::int[], $6::numeric[]) AS t(e, r, s, n, l)`,
        [
          unitId,
          result.rankings.map((r) => r.explanationId),
          result.rankings.map((r) => r.rank),
          result.rankings.map((r) => r.score),
          result.rankings.map((r) => r.readers),
          result.rankings.map((r) => r.liftSum),
        ],
      );
    }

    if (result.levels.length) {
      await client.query(
        `INSERT INTO levels (student_id, skill_id, level)
         SELECT * FROM unnest($1::uuid[], $2::uuid[], $3::text[])
         ON CONFLICT (student_id, skill_id) DO UPDATE SET level = EXCLUDED.level`,
        [
          result.levels.map((l) => l.studentId),
          result.levels.map((l) => l.skillId),
          result.levels.map((l) => l.level),
        ],
      );
    }

    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

type Queryable = Pick<PoolClient, "query">;

/** The rows the engine reads for one unit (also used by the teacher's "How credit works" panel). */
export async function loadCreditInput(db: Queryable, unitId: string, pbm: boolean): Promise<CreditInput> {
  const [students, skills, attempts, explanations, views] = await Promise.all([
    db.query<{ id: string }>("SELECT id FROM students WHERE unit_id = $1", [unitId]),
    db.query<{ id: string }>("SELECT id FROM skills WHERE unit_id = $1 ORDER BY position", [unitId]),
    db.query<AttemptRow>(
      `SELECT a.student_id AS "studentId", a.skill_id AS "skillId", a.phase,
              a.correct, a.total, a.taken_at AS "takenAt"
         FROM quiz_attempts a JOIN skills k ON k.id = a.skill_id
        WHERE k.unit_id = $1`,
      [unitId],
    ),
    db.query<ExplanationRow>(
      `SELECT e.id, e.skill_id AS "skillId", e.author_student_id AS "authorStudentId",
              e.author_is_teacher AS "authorIsTeacher", e.status, e.upvotes,
              e.created_at AS "createdAt"
         FROM explanations e JOIN skills k ON k.id = e.skill_id
        WHERE k.unit_id = $1`,
      [unitId],
    ),
    db.query<ViewRow>(
      `SELECT v.explanation_id AS "explanationId", v.student_id AS "studentId",
              v.opened_at AS "openedAt"
         FROM views v
         JOIN explanations e ON e.id = v.explanation_id
         JOIN skills k ON k.id = e.skill_id
        WHERE k.unit_id = $1`,
      [unitId],
    ),
  ]);

  return {
    studentIds: students.rows.map((r) => r.id),
    skillIds: skills.rows.map((r) => r.id),
    attempts: attempts.rows,
    explanations: explanations.rows,
    views: views.rows,
    pbm,
  };
}

/** Recompute without failing the caller (used after quiz submits and teacher flags). */
export async function recomputeQuietly(unitId: string): Promise<void> {
  try {
    await recomputeUnitCredit(unitId);
  } catch (err) {
    console.error("[credit] recompute failed:", err);
  }
}
