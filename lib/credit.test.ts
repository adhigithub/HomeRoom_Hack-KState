import assert from "node:assert/strict";
import { test } from "node:test";
import { computeCredit, totalsByHelper, type CreditInput } from "./credit";

// Demo story (HomeRoom.md §12): Maya goes 2/5 → 5/5 (+3) after reading Jordan's
// explanation; the class averages +1, so Jordan earns 2 credits. PBM on ranks
// Jordan's explanation first; PBM off pins the teacher's.

const t = (min: number) => new Date(Date.UTC(2026, 11, 5, 10, min));
const S = "skill-setup";

function scenario(): CreditInput {
  const quiz = (studentId: string, pre: number, post: number) => [
    { studentId, skillId: S, phase: "pre" as const, correct: pre, total: 5, takenAt: t(0) },
    { studentId, skillId: S, phase: "post" as const, correct: post, total: 5, takenAt: t(30) },
  ];
  return {
    studentIds: ["maya", "jordan", "alex", "priya"],
    skillIds: [S],
    attempts: [
      ...quiz("maya", 2, 5), // +3
      ...quiz("jordan", 5, 5), // 0
      ...quiz("alex", 3, 3), // 0
      ...quiz("priya", 3, 4), // +1   → class average +1
    ],
    explanations: [
      { id: "teacher-ex", skillId: S, authorStudentId: null, authorIsTeacher: true, status: "live", upvotes: 0, createdAt: t(1) },
      { id: "jordan-ex", skillId: S, authorStudentId: "jordan", authorIsTeacher: false, status: "live", upvotes: 1, createdAt: t(2) },
      { id: "wrong-ex", skillId: S, authorStudentId: "alex", authorIsTeacher: false, status: "flagged", upvotes: 4, createdAt: t(3) },
    ],
    views: [
      { explanationId: "jordan-ex", studentId: "maya", openedAt: t(10) },
      { explanationId: "wrong-ex", studentId: "maya", openedAt: t(11) }, // flagged: earns nothing
      { explanationId: "teacher-ex", studentId: "priya", openedAt: t(12) },
      { explanationId: "jordan-ex", studentId: "jordan", openedAt: t(13) }, // own: ignored
    ],
    pbm: true,
  };
}

test("PBM on: Jordan earns 2 credits from Maya", () => {
  const r = computeCredit(scenario());
  assert.equal(r.classAvgDelta[S], 1);
  assert.deepEqual(r.credits, [{ helperStudentId: "jordan", learnerStudentId: "maya", skillId: S, amount: 2 }]);
  assert.equal(totalsByHelper(r.credits).get("jordan"), 2);
  assert.equal(totalsByHelper(r.credits).has("alex"), false);
});

test("PBM on: Jordan's explanation outranks the teacher's; flagged sinks", () => {
  const r = computeCredit(scenario());
  const order = r.rankings.map((x) => x.explanationId);
  assert.deepEqual(order, ["jordan-ex", "teacher-ex", "wrong-ex"]);
  const jordan = r.rankings.find((x) => x.explanationId === "jordan-ex")!;
  assert.equal(jordan.readers, 1);
  assert.equal(jordan.score, (2 + 1) / (1 + 2)); // smoothed (§5.2)
});

test("PBM off: teacher pinned first, credit is upvotes, everyone is a Learner", () => {
  const r = computeCredit({ ...scenario(), pbm: false });
  assert.deepEqual(
    r.rankings.map((x) => x.explanationId),
    ["teacher-ex", "jordan-ex", "wrong-ex"],
  );
  assert.deepEqual(r.credits, [{ helperStudentId: "jordan", learnerStudentId: null, skillId: S, amount: 1 }]);
  assert.ok(r.levels.every((l) => l.level === "learner"));
});

test("opens after the post-quiz don't count", () => {
  const input = scenario();
  input.views[0] = { ...input.views[0], openedAt: t(45) };
  assert.equal(computeCredit(input).credits.length, 0);
});

test("extra gain is split across distinct helpers", () => {
  const input = scenario();
  input.views.push({ explanationId: "teacher-ex", studentId: "maya", openedAt: t(14) });
  const r = computeCredit(input);
  // Maya read Jordan and the teacher: 2 split two ways; the teacher's half isn't ledgered.
  assert.deepEqual(r.credits, [{ helperStudentId: "jordan", learnerStudentId: "maya", skillId: S, amount: 1 }]);
});

test("levels: mastery makes an Explainer, mastery + enough credit a Mentor; a flag drops you to Learner", () => {
  const r = computeCredit(scenario());
  const level = (s: string) => r.levels.find((l) => l.studentId === s)!.level;
  assert.equal(level("maya"), "explainer"); // post 5/5 ≥ 80%
  assert.equal(level("jordan"), "mentor"); // mastery on every skill + 2 credits (bar is 2 in a class of 4)
  assert.equal(level("alex"), "learner"); // flagged explanation
  assert.equal(level("priya"), "explainer"); // 4/5 = 80%
});

test("levels: the Mentor credit bar scales with class size", () => {
  const input = scenario();
  // Same Jordan, but in a class of 12 who took both quizzes the bar is 6: he stays an Explainer.
  // (The 8 newcomers don't improve, which lowers the class average: Jordan gets ~2.7, still < 6.)
  for (const s of ["a", "b", "c", "d", "e", "f", "g", "h"]) {
    input.studentIds.push(s);
    input.attempts.push(
      { studentId: s, skillId: S, phase: "pre", correct: 2, total: 5, takenAt: t(0) },
      { studentId: s, skillId: S, phase: "post", correct: 2, total: 5, takenAt: t(30) },
    );
  }
  const r = computeCredit(input);
  assert.equal(r.levels.find((l) => l.studentId === "jordan")!.level, "explainer");
});

test("levels: mastery on every skill + 10 credits makes a Mentor", () => {
  const input = scenario();
  // Eight more classmates go 0 → 5 after reading Jordan. Their +5 also lifts the class
  // average (to ~3.67), so each gives Jordan ~1.33: about 10.7 credits in all.
  for (const s of ["a", "b", "c", "d", "e", "f", "g", "h"]) {
    input.studentIds.push(s);
    input.attempts.push(
      { studentId: s, skillId: S, phase: "pre", correct: 0, total: 5, takenAt: t(0) },
      { studentId: s, skillId: S, phase: "post", correct: 5, total: 5, takenAt: t(30) },
    );
    input.views.push({ explanationId: "jordan-ex", studentId: s, openedAt: t(20) });
  }
  const r = computeCredit(input);
  assert.ok(totalsByHelper(r.credits).get("jordan")! >= 10);
  assert.equal(r.levels.find((l) => l.studentId === "jordan")!.level, "mentor");
});

test("uneven question counts compare percentages, not raw counts", () => {
  const input = scenario();
  // Maya's pre-quiz had 2 questions on the skill (0 right), post had 1 (1 right): 0% → 100%.
  input.attempts[0] = { ...input.attempts[0], correct: 0, total: 2 };
  input.attempts[1] = { ...input.attempts[1], correct: 1, total: 1 };
  const maya = computeCredit(input).gains.find((g) => g.studentId === "maya")!;
  assert.equal(maya.delta, 1); // one post-quiz question's worth, not 1 − 0 on mismatched scales
});
