import "server-only";
import { query } from "./db";
import type { Level } from "./credit";
import { getResults } from "./results";

// What a student sees after finishing the post-quiz:
//  - review: each pre-quiz and post-quiz question with their pick and the right answer (only once
//    the post-quiz is done, so answers never leak before it is taken);
//  - class: everyone's contributions (explanations shared, classmates helped, credit, level),
//    from the same credit engine as the teacher's Results page. No quiz scores of others.

export type ReviewItem = {
  skill: string;
  prompt: string;
  choices: string[];
  answerIndex: number;
  chosenIndex: number | null; // -1 = "I don't know"; null for quizzes taken before picks were saved
};

export type Contributor = {
  id: string;
  name: string;
  isAI: boolean;
  isYou: boolean;
  shared: number;
  helped: number;
  credit: number;
  level: Level;
};

export type PostSummary = {
  review: { pre: ReviewItem[] | null; post: ReviewItem[] | null };
  class: {
    contributors: Contributor[];
    totals: { shared: number; helped: number; mentors: number; finished: number; students: number };
  };
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function getPostSummary(studentId: string): Promise<PostSummary | null> {
  if (!UUID.test(studentId)) return null;
  const [student] = await query<{ unit_id: string; done: boolean }>(
    `SELECT s.unit_id,
            EXISTS (SELECT 1 FROM quiz_attempts a WHERE a.student_id = s.id AND a.phase = 'post') AS done
       FROM students s WHERE s.id = $1`,
    [studentId],
  );
  if (!student?.done) return null;

  const [pre, post] = await Promise.all([
    loadReview(studentId, student.unit_id, "pre"),
    loadReview(studentId, student.unit_id, "post"),
  ]);
  const review = { pre, post };

  const results = await getResults(student.unit_id);
  const sharedRows = await query<{ id: string; n: number }>(
    `SELECT e.author_student_id AS id, count(*)::int AS n
       FROM explanations e JOIN skills k ON k.id = e.skill_id
      WHERE k.unit_id = $1 AND e.author_student_id IS NOT NULL AND e.status <> 'hidden'
      GROUP BY 1`,
    [student.unit_id],
  );
  const shared = new Map(sharedRows.map((r) => [r.id, r.n]));

  const contributors: Contributor[] = (results?.students ?? [])
    .map((s) => ({
      id: s.id,
      name: s.name,
      isAI: s.isAI,
      isYou: s.id === studentId,
      shared: shared.get(s.id) ?? 0,
      helped: s.helped,
      credit: s.credit,
      level: s.level,
    }))
    .sort((a, b) => b.credit - a.credit || b.helped - a.helped || b.shared - a.shared || a.name.localeCompare(b.name));

  return {
    review,
    class: {
      contributors,
      totals: {
        shared: contributors.reduce((n, c) => n + c.shared, 0),
        helped: contributors.reduce((n, c) => n + c.helped, 0),
        mentors: contributors.filter((c) => c.level === "mentor").length,
        finished: results?.totals.finished ?? 0,
        students: results?.totals.students ?? contributors.length,
      },
    },
  };
}

// One quiz's questions with the student's picks; null if none of their picks were saved.
async function loadReview(studentId: string, unitId: string, phase: "pre" | "post"): Promise<ReviewItem[] | null> {
  const rows = await query<{
    skill: string;
    prompt: string;
    choices: string[];
    answer_index: number;
    choice_index: number | null;
  }>(
    `SELECT k.name AS skill, q.prompt, q.choices, q.answer_index, r.choice_index
       FROM questions q
       JOIN skills k ON k.id = q.skill_id
       LEFT JOIN quiz_responses r ON r.question_id = q.id AND r.student_id = $1
      WHERE q.unit_id = $2 AND q.phase = $3
      ORDER BY q.position`,
    [studentId, unitId, phase],
  );
  if (!rows.some((r) => r.choice_index !== null)) return null;
  return rows.map((r) => ({
    skill: r.skill,
    prompt: r.prompt,
    choices: r.choices,
    answerIndex: r.answer_index,
    chosenIndex: r.choice_index,
  }));
}
