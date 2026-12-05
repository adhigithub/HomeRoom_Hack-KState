// Pure grading for pre/post quizzes (steps 3 + 5). No DB here, so it is easy to test.

export type Phase = "pre" | "post";

export type GradableQuestion = { id: string; skillId: string; answerIndex: number };
export type Answer = { questionId: string; choiceIndex: number };

export type SkillScore = { skillId: string; correct: number; total: number; score: number };

export class QuizInputError extends Error {}

/**
 * Grades one quiz. Every question must be answered exactly once, and no
 * unknown question ids are allowed. Returns one score per skill (0 to 1),
 * in the order skills first appear in `questions`.
 */
export function gradeQuiz(questions: GradableQuestion[], answers: Answer[]): SkillScore[] {
  if (questions.length === 0) throw new QuizInputError("This quiz has no questions.");

  const byId = new Map(questions.map((q) => [q.id, q]));
  const chosen = new Map<string, number>();
  for (const a of answers) {
    if (!byId.has(a.questionId)) throw new QuizInputError("Answer for a question not in this quiz.");
    if (chosen.has(a.questionId)) throw new QuizInputError("A question was answered twice.");
    chosen.set(a.questionId, a.choiceIndex);
  }
  if (chosen.size !== questions.length) throw new QuizInputError("Answer every question first.");

  const bySkill = new Map<string, SkillScore>();
  for (const q of questions) {
    const s = bySkill.get(q.skillId) ?? { skillId: q.skillId, correct: 0, total: 0, score: 0 };
    s.total += 1;
    if (chosen.get(q.id) === q.answerIndex) s.correct += 1;
    bySkill.set(q.skillId, s);
  }
  return [...bySkill.values()].map((s) => ({ ...s, score: s.correct / s.total }));
}
