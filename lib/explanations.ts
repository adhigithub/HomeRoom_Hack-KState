import "server-only";
import { query } from "./db";

// Explanation board (step 4): saving, listing, opening, and teacher review.

export type Level = "learner" | "explainer" | "mentor";
export type ExplanationStatus = "pending" | "live" | "flagged" | "hidden";

export type Explanation = {
  id: string;
  skillId: string;
  authorStudentId: string | null;
  authorName: string;
  authorIsTeacher: boolean;
  authorLevel: Level | null; // null for the teacher
  text: string;
  source: "typed" | "voice";
  status: ExplanationStatus;
  checkStatus: "ok" | "possible_error";
  checkReason: string | null;
  challengerOf: string | null;
  challengerOfAuthor: string | null;
  upvotes: number;
  readers: number; // distinct students who opened it (not counting the author)
  createdAt: string;
};

export type SkillRef = { skillId: string; unitId: string; name: string; topic: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (s: string) => UUID.test(s);

export async function getSkill(skillId: string): Promise<SkillRef | null> {
  if (!isUuid(skillId)) return null;
  const [row] = await query<{ id: string; unit_id: string; name: string; topic: string }>(
    `SELECT k.id, k.unit_id, k.name, u.topic
       FROM skills k JOIN units u ON u.id = k.unit_id
      WHERE k.id = $1`,
    [skillId],
  );
  return row ? { skillId: row.id, unitId: row.unit_id, name: row.name, topic: row.topic } : null;
}

export async function getUnitSkills(
  unitId: string,
): Promise<{ topic: string; skills: { id: string; name: string }[] } | null> {
  if (!isUuid(unitId)) return null;
  const [unit] = await query<{ topic: string }>("SELECT topic FROM units WHERE id = $1", [unitId]);
  if (!unit) return null;
  const skills = await query<{ id: string; name: string }>(
    "SELECT id, name FROM skills WHERE unit_id = $1 ORDER BY position, name",
    [unitId],
  );
  return { topic: unit.topic, skills };
}

export async function getStudentUnit(studentId: string): Promise<string | null> {
  if (!isUuid(studentId)) return null;
  const [row] = await query<{ unit_id: string }>("SELECT unit_id FROM students WHERE id = $1", [
    studentId,
  ]);
  return row?.unit_id ?? null;
}

export async function getLevel(studentId: string, skillId: string): Promise<Level> {
  const [row] = await query<{ level: Level }>(
    "SELECT level FROM levels WHERE student_id = $1 AND skill_id = $2",
    [studentId, skillId],
  );
  return row?.level ?? "learner";
}

const SELECT_EXPLANATIONS = `
  SELECT e.id,
         e.skill_id            AS "skillId",
         e.author_student_id   AS "authorStudentId",
         CASE WHEN e.author_is_teacher THEN u.teacher_name ELSE s.display_name END AS "authorName",
         e.author_is_teacher   AS "authorIsTeacher",
         CASE WHEN e.author_is_teacher THEN NULL ELSE COALESCE(l.level, 'learner') END AS "authorLevel",
         e.text, e.source, e.status,
         e.check_status        AS "checkStatus",
         e.check_reason        AS "checkReason",
         e.challenger_of       AS "challengerOf",
         CASE WHEN c.id IS NULL THEN NULL
              WHEN c.author_is_teacher THEN u.teacher_name
              ELSE cs.display_name END AS "challengerOfAuthor",
         e.upvotes,
         (SELECT count(DISTINCT v.student_id)::int FROM views v
           WHERE v.explanation_id = e.id
             AND v.student_id IS DISTINCT FROM e.author_student_id) AS readers,
         e.created_at          AS "createdAt"
    FROM explanations e
    JOIN skills sk        ON sk.id = e.skill_id
    JOIN units u          ON u.id = sk.unit_id
    LEFT JOIN students s  ON s.id = e.author_student_id
    LEFT JOIN levels l    ON l.student_id = e.author_student_id AND l.skill_id = e.skill_id
    LEFT JOIN explanations c ON c.id = e.challenger_of
    LEFT JOIN students cs ON cs.id = c.author_student_id
    LEFT JOIN explanation_scores es ON es.explanation_id = e.id`;

/**
 * Explanations for one skill.
 * - Students see live + flagged ones, plus their own pending ones.
 * - The teacher (viewer = "teacher") sees everything except hidden, pending first.
 *
 * Order: the credit engine's saved rank (explanation_scores, computed with the unit's
 * PBM setting) comes first. Explanations posted since the last recompute follow:
 * pbm=off pins the teacher's first, then most upvoted; pbm=on lists oldest first.
 */
export async function listExplanations(
  skillId: string,
  opts: { viewer: { studentId: string } | "teacher"; pbm: boolean },
): Promise<Explanation[]> {
  const isTeacher = opts.viewer === "teacher";
  const studentId = opts.viewer === "teacher" ? null : opts.viewer.studentId;

  const visibility = isTeacher
    ? "e.status <> 'hidden'"
    : "(e.status IN ('live', 'flagged') OR (e.status = 'pending' AND e.author_student_id = $2))";

  const fallback = opts.pbm ? "e.created_at" : "e.author_is_teacher DESC, e.upvotes DESC, e.created_at";
  const order = isTeacher
    ? `(e.status = 'pending') DESC, es.rank NULLS LAST, ${fallback}`
    : `es.rank NULLS LAST, ${fallback}`;

  const params: unknown[] = isTeacher ? [skillId] : [skillId, studentId];
  return query<Explanation>(
    `${SELECT_EXPLANATIONS}
      WHERE e.skill_id = $1 AND ${visibility}
      ORDER BY ${order}`,
    params,
  );
}

export async function getExplanation(id: string) {
  if (!isUuid(id)) return null;
  const [row] = await query<{ id: string; skill_id: string; author_student_id: string | null; status: ExplanationStatus }>(
    "SELECT id, skill_id, author_student_id, status FROM explanations WHERE id = $1",
    [id],
  );
  return row ?? null;
}

export async function createExplanation(input: {
  skillId: string;
  authorStudentId: string | null;
  authorIsTeacher: boolean;
  text: string;
  source: "typed" | "voice";
  status: ExplanationStatus;
  checkStatus: "ok" | "possible_error";
  checkReason: string | null;
  challengerOf: string | null;
}): Promise<string> {
  const [row] = await query<{ id: string }>(
    `INSERT INTO explanations
       (skill_id, author_student_id, author_is_teacher, text, source, status,
        check_status, check_reason, challenger_of)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING id`,
    [
      input.skillId,
      input.authorStudentId,
      input.authorIsTeacher,
      input.text,
      input.source,
      input.status,
      input.checkStatus,
      input.checkReason,
      input.challengerOf,
    ],
  );
  return row.id;
}

export async function recordView(explanationId: string, studentId: string): Promise<void> {
  await query("INSERT INTO views (explanation_id, student_id) VALUES ($1, $2)", [
    explanationId,
    studentId,
  ]);
}

export async function setExplanationStatus(
  id: string,
  status: Exclude<ExplanationStatus, "pending">,
  reason: string | null,
): Promise<boolean> {
  const rows = await query<{ id: string }>(
    `UPDATE explanations
        SET status = $2,
            check_reason = CASE WHEN $2 = 'flagged' THEN COALESCE($3, check_reason) ELSE check_reason END
      WHERE id = $1
      RETURNING id`,
    [id, status, reason],
  );
  return rows.length > 0;
}

/**
 * Who sees a new explanation right away (§5.3, §5.5):
 * the teacher's go live; a possible error always waits for the teacher (Gemini suggests,
 * the teacher decides); otherwise Learners wait and Explainers/Mentors go live.
 */
export function initialStatus(opts: {
  isTeacher: boolean;
  level: Level | null;
  checkStatus: "ok" | "possible_error";
}): "live" | "pending" {
  if (opts.isTeacher) return "live";
  if (opts.checkStatus === "possible_error") return "pending";
  return opts.level && opts.level !== "learner" ? "live" : "pending";
}
