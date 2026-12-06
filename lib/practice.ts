import "server-only";
import { query } from "./db";

// The pre-quiz questions for one skill, with answers, for that skill's Learn or Explain screen.
// Only pre-quiz questions (the post-quiz must stay unseen), and only after the student has
// finished the pre-quiz, so nothing is revealed before they answer it themselves.

export type SkillQuestion = {
  id: string;
  prompt: string;
  choices: string[];
  answerIndex: number;
  yourPick: number | null; // their pre-quiz pick; -1 = "I don't know"; null if not saved
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function getSkillQuestions(studentId: string, skillId: string): Promise<SkillQuestion[] | null> {
  if (!UUID.test(studentId) || !UUID.test(skillId)) return null;
  const [ok] = await query<{ ok: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM students s JOIN skills k ON k.unit_id = s.unit_id
        WHERE s.id = $1 AND k.id = $2
          AND EXISTS (SELECT 1 FROM quiz_attempts a WHERE a.student_id = s.id AND a.phase = 'pre')
     ) AS ok`,
    [studentId, skillId],
  );
  if (!ok?.ok) return null;

  const rows = await query<{ id: string; prompt: string; choices: string[]; answer_index: number; choice_index: number | null }>(
    `SELECT q.id, q.prompt, q.choices, q.answer_index, r.choice_index
       FROM questions q
       LEFT JOIN quiz_responses r ON r.question_id = q.id AND r.student_id = $1
      WHERE q.skill_id = $2 AND q.phase = 'pre'
      ORDER BY q.position`,
    [studentId, skillId],
  );
  return rows.map((r) => ({
    id: r.id,
    prompt: r.prompt,
    choices: r.choices,
    answerIndex: r.answer_index,
    yourPick: r.choice_index,
  }));
}
