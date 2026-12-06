import "server-only";
import { connection } from "next/server";
import { recomputeQuietly } from "./creditStore";
import { getPool } from "./db";
import { gradeQuiz, QuizInputError, type Answer, type Phase } from "./quizGrading";

// Loading and submitting pre/post quizzes for a student (steps 3 + 5).
// Students never receive answer_index; grading happens only on the server.

export type StudentQuestion = { id: string; skillId: string; prompt: string; choices: string[] };

export type SkillResult = {
  skillId: string;
  name: string;
  correct: number;
  total: number;
  score: number;
};

export type QuizResult = { phase: Phase; correct: number; total: number; skills: SkillResult[] };

export type QuizState =
  | { status: "open"; phase: Phase; unitTopic: string; questions: StudentQuestion[] }
  | { status: "done"; phase: Phase; unitTopic: string; result: QuizResult }
  | { status: "locked"; phase: Phase; unitTopic: string; reason: string };

export { QuizInputError };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Queryable = { query: ReturnType<typeof getPool>["query"] };

async function findStudent(db: Queryable, studentId: string) {
  if (!UUID.test(studentId)) return null;
  const { rows } = await db.query<{ unit_id: string; topic: string }>(
    `SELECT s.unit_id, u.topic FROM students s JOIN units u ON u.id = s.unit_id WHERE s.id = $1`,
    [studentId],
  );
  return rows[0] ?? null;
}

async function loadResult(
  db: Queryable,
  studentId: string,
  phase: Phase,
): Promise<QuizResult | null> {
  const { rows } = await db.query<{
    skill_id: string;
    name: string;
    correct: number;
    total: number;
    score: string;
  }>(
    `SELECT a.skill_id, k.name, a.correct, a.total, a.score
     FROM quiz_attempts a JOIN skills k ON k.id = a.skill_id
     WHERE a.student_id = $1 AND a.phase = $2
     ORDER BY k.position`,
    [studentId, phase],
  );
  if (rows.length === 0) return null;
  const skills = rows.map((r) => ({
    skillId: r.skill_id,
    name: r.name,
    correct: r.correct,
    total: r.total,
    score: Number(r.score),
  }));
  return {
    phase,
    correct: skills.reduce((n, s) => n + s.correct, 0),
    total: skills.reduce((n, s) => n + s.total, 0),
    skills,
  };
}

/** What the student should see for this phase: questions, their result, or locked. */
export async function getQuizState(studentId: string, phase: Phase): Promise<QuizState | null> {
  await connection();
  const db = getPool();
  const student = await findStudent(db, studentId);
  if (!student) return null;
  const unitTopic = student.topic;

  const done = await loadResult(db, studentId, phase);
  if (done) return { status: "done", phase, unitTopic, result: done };

  if (phase === "post" && !(await loadResult(db, studentId, "pre"))) {
    return { status: "locked", phase, unitTopic, reason: "Take the pre-quiz first." };
  }

  const { rows } = await db.query<{
    id: string;
    skill_id: string;
    prompt: string;
    choices: string[];
  }>(
    `SELECT id, skill_id, prompt, choices FROM questions
     WHERE unit_id = $1 AND phase = $2 ORDER BY position`,
    [student.unit_id, phase],
  );
  return {
    status: "open",
    phase,
    unitTopic,
    questions: rows.map((q) => ({ id: q.id, skillId: q.skill_id, prompt: q.prompt, choices: q.choices })),
  };
}

/**
 * Grades and saves a quiz. One attempt per student per phase; the post-quiz
 * needs a pre-quiz first. Returns null if the student doesn't exist.
 * Throws QuizInputError for answers the student can fix.
 */
export async function submitQuiz(
  studentId: string,
  phase: Phase,
  answers: Answer[],
): Promise<QuizResult | null> {
  const client = await getPool().connect();
  let result: QuizResult | null = null;
  let unitId: string | null = null;
  try {
    await client.query("BEGIN");
    const student = await findStudent(client, studentId);
    if (!student) {
      await client.query("ROLLBACK");
      return null;
    }

    // Two taps on Submit at once must not save two attempts: lock this student + phase.
    await client.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`quiz:${studentId}:${phase}`]);

    if (await loadResult(client, studentId, phase)) {
      throw new QuizInputError(`You already took the ${phase}-quiz.`);
    }
    if (phase === "post" && !(await loadResult(client, studentId, "pre"))) {
      throw new QuizInputError("Take the pre-quiz first.");
    }

    const { rows: questions } = await client.query<{
      id: string;
      skill_id: string;
      answer_index: number;
    }>(
      `SELECT id, skill_id, answer_index FROM questions WHERE unit_id = $1 AND phase = $2`,
      [student.unit_id, phase],
    );
    const scores = gradeQuiz(
      questions.map((q) => ({ id: q.id, skillId: q.skill_id, answerIndex: q.answer_index })),
      answers,
    );

    // Keep each pick for the answer review after the post-quiz.
    await client.query(
      `INSERT INTO quiz_responses (student_id, question_id, choice_index)
       SELECT $1, a.qid, a.choice FROM unnest($2::uuid[], $3::int[]) AS a(qid, choice)
       ON CONFLICT (student_id, question_id) DO NOTHING`,
      // "I don't know" (-1) is graded as not correct and isn't stored as a pick.
      [
        studentId,
        answers.filter((a) => a.choiceIndex >= 0).map((a) => a.questionId),
        answers.filter((a) => a.choiceIndex >= 0).map((a) => a.choiceIndex),
      ],
    );

    for (const s of scores) {
      await client.query(
        `INSERT INTO quiz_attempts (student_id, skill_id, phase, correct, total, score)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [studentId, s.skillId, phase, s.correct, s.total, s.score],
      );
    }

    result = await loadResult(client, studentId, phase);
    await client.query("COMMIT");
    unitId = student.unit_id;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }

  // A finished post-quiz is new evidence: refresh credit, board ranks and levels.
  if (phase === "post" && unitId) await recomputeQuietly(unitId);
  return result;
}
