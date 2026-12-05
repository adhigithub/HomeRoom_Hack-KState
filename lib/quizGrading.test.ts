import assert from "node:assert/strict";
import { test } from "node:test";
import { gradeQuiz, QuizInputError } from "./quizGrading";

// Maya's demo pre-quiz: 2 of 5 right (HomeRoom.md §12).
const Q = [
  { id: "q1", skillId: "setup", answerIndex: 0 },
  { id: "q2", skillId: "setup", answerIndex: 2 },
  { id: "q3", skillId: "square", answerIndex: 1 },
  { id: "q4", skillId: "square", answerIndex: 3 },
  { id: "q5", skillId: "evaluate", answerIndex: 1 },
];

test("scores each skill separately", () => {
  const scores = gradeQuiz(Q, [
    { questionId: "q1", choiceIndex: 0 }, // right
    { questionId: "q2", choiceIndex: 1 },
    { questionId: "q3", choiceIndex: 1 }, // right
    { questionId: "q4", choiceIndex: 0 },
    { questionId: "q5", choiceIndex: 0 },
  ]);
  assert.deepEqual(scores, [
    { skillId: "setup", correct: 1, total: 2, score: 0.5 },
    { skillId: "square", correct: 1, total: 2, score: 0.5 },
    { skillId: "evaluate", correct: 0, total: 1, score: 0 },
  ]);
});

test("all right gives 1 on every skill", () => {
  const scores = gradeQuiz(
    Q,
    Q.map((q) => ({ questionId: q.id, choiceIndex: q.answerIndex })),
  );
  assert.ok(scores.every((s) => s.score === 1));
});

test("rejects missing, duplicate and unknown answers", () => {
  const all = Q.map((q) => ({ questionId: q.id, choiceIndex: 0 }));
  assert.throws(() => gradeQuiz(Q, all.slice(1)), QuizInputError);
  assert.throws(() => gradeQuiz(Q, [...all, all[0]]), QuizInputError);
  assert.throws(() => gradeQuiz(Q, [...all.slice(1), { questionId: "nope", choiceIndex: 0 }]), QuizInputError);
});
