import "server-only";
import { MASTERY_SCORE } from "./config";
import { query } from "./db";

// "Your path" (step 4, simplified): one row per skill, personalized by the pre-quiz.
// Comparative Advantage: a skill you already know → Explain it; one you missed → Learn it.

export type PathMode = "learn" | "explain";

export type PathSkill = {
  id: string;
  name: string;
  pre: { correct: number; total: number } | null;
  mode: PathMode;
  done: boolean;
};

export type StudentPath = {
  studentName: string;
  preDone: boolean;
  postDone: boolean;
  skills: PathSkill[];
  /** Reached Mentor (credit engine) and so may pick the next mission. */
  isMentor: boolean;
  /** The next mission's title, if a Mentor has picked one. */
  nextMission: string | null;
};

export async function getStudentPath(studentId: string, unitId: string): Promise<StudentPath | null> {
  const [student] = await query<{ display_name: string }>(
    "SELECT display_name FROM students WHERE id = $1 AND unit_id = $2",
    [studentId, unitId],
  );
  if (!student) return null;

  const rows = await query<{
    id: string;
    name: string;
    pre_correct: number | null;
    pre_total: number | null;
    pre_score: string | null;
    got_it: boolean;
    explained: boolean;
  }>(
    `SELECT k.id, k.name,
            pre.correct AS pre_correct, pre.total AS pre_total, pre.score AS pre_score,
            EXISTS (SELECT 1 FROM explanation_feedback f
                      JOIN explanations e ON e.id = f.explanation_id
                     WHERE f.student_id = $1 AND f.helped AND e.skill_id = k.id) AS got_it,
            EXISTS (SELECT 1 FROM explanations e
                     WHERE e.author_student_id = $1 AND e.skill_id = k.id
                       AND e.status <> 'hidden') AS explained
       FROM skills k
       LEFT JOIN LATERAL (
         SELECT correct, total, score FROM quiz_attempts
          WHERE student_id = $1 AND skill_id = k.id AND phase = 'pre'
          ORDER BY taken_at DESC LIMIT 1
       ) pre ON true
      WHERE k.unit_id = $2
      ORDER BY k.position, k.name`,
    [studentId, unitId],
  );

  const [post] = await query<{ n: number }>(
    `SELECT count(*)::int AS n FROM quiz_attempts a JOIN skills k ON k.id = a.skill_id
      WHERE a.student_id = $1 AND k.unit_id = $2 AND a.phase = 'post'`,
    [studentId, unitId],
  );

  const [extra] = await query<{ is_mentor: boolean; next_title: string | null }>(
    `SELECT EXISTS (SELECT 1 FROM levels l JOIN skills k ON k.id = l.skill_id
                     WHERE l.student_id = $1 AND k.unit_id = $2 AND l.level = 'mentor') AS is_mentor,
            (SELECT next_mission->'mission'->>'title' FROM units WHERE id = $2) AS next_title`,
    [studentId, unitId],
  );

  const skills: PathSkill[] = rows.map((r) => {
    const mastered = r.pre_score !== null && Number(r.pre_score) >= MASTERY_SCORE;
    const mode: PathMode = mastered ? "explain" : "learn";
    return {
      id: r.id,
      name: r.name,
      pre: r.pre_total ? { correct: r.pre_correct ?? 0, total: r.pre_total } : null,
      mode,
      done: mode === "learn" ? r.got_it : r.explained,
    };
  });

  return {
    studentName: student.display_name,
    preDone: skills.some((s) => s.pre !== null),
    postDone: post.n > 0,
    skills,
    isMentor: Boolean(extra?.is_mentor),
    nextMission: extra?.next_title ?? null,
  };
}

export async function recordFeedback(explanationId: string, studentId: string, helped: boolean) {
  await query(
    "INSERT INTO explanation_feedback (explanation_id, student_id, helped) VALUES ($1, $2, $3)",
    [explanationId, studentId, helped],
  );
}
