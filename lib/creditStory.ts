import "server-only";
import { computeCredit } from "./credit";
import { loadCreditInput } from "./creditStore";
import { getPool } from "./db";

// "How credit works" (teacher unit page): the credit engine's result, told as stories a
// judge can follow. One story = one learner on one skill: what they read, how much they
// improved, the class average, and who got credit. Uses the same engine (lib/credit.ts),
// always with PBM rules, so the panel explains PBM credit even while the switch is off.

export type StoryHelper = { name: string; isTeacher: boolean; amount: number };
export type CreditStory = {
  learner: string;
  skill: string;
  pre: { correct: number; total: number };
  post: { correct: number; total: number };
  delta: number; // in post-quiz questions
  classAvg: number;
  extra: number;
  helpers: StoryHelper[];
};
export type CreditStoryResult = {
  pbmOn: boolean;
  stories: CreditStory[];
  leaders: { name: string; lift: number }[];
};

const r1 = (x: number) => Math.round(x * 10) / 10;

export async function getCreditStory(unitId: string): Promise<CreditStoryResult | null> {
  const pool = getPool();
  const unit = await pool.query<{ pbm_on: boolean; teacher_name: string }>(
    "SELECT pbm_on, teacher_name FROM units WHERE id = $1",
    [unitId],
  );
  if (!unit.rows[0]) return null;
  const [names, skills] = await Promise.all([
    pool.query<{ id: string; display_name: string }>("SELECT id, display_name FROM students WHERE unit_id = $1", [unitId]),
    pool.query<{ id: string; name: string }>("SELECT id, name FROM skills WHERE unit_id = $1", [unitId]),
  ]);
  const studentName = new Map(names.rows.map((r) => [r.id, r.display_name]));
  const skillName = new Map(skills.rows.map((r) => [r.id, r.name]));
  const teacherName = unit.rows[0].teacher_name || "Teacher";

  const input = await loadCreditInput(pool, unitId, true);
  const result = computeCredit(input);

  // Same reading rule as the engine: a live explanation by someone else, opened before the post-quiz.
  const latest = new Map<string, (typeof input.attempts)[number]>();
  for (const a of input.attempts) {
    const k = `${a.studentId}|${a.skillId}|${a.phase}`;
    const prev = latest.get(k);
    if (!prev || prev.takenAt < a.takenAt) latest.set(k, a);
  }
  const explById = new Map(input.explanations.map((e) => [e.id, e]));
  const read = new Map<string, Set<string>>(); // learner|skill -> author keys
  for (const v of input.views) {
    const e = explById.get(v.explanationId);
    if (!e || e.status !== "live" || (!e.authorIsTeacher && e.authorStudentId === v.studentId)) continue;
    const post = latest.get(`${v.studentId}|${e.skillId}|post`);
    if (!post || v.openedAt >= post.takenAt) continue;
    const k = `${v.studentId}|${e.skillId}`;
    if (!read.has(k)) read.set(k, new Set());
    read.get(k)!.add(e.authorIsTeacher ? "teacher" : e.authorStudentId!);
  }

  const stories: CreditStory[] = [];
  for (const g of result.gains) {
    const authors = read.get(`${g.studentId}|${g.skillId}`);
    if (!authors?.size) continue; // only learners who read someone's explanation
    const pre = latest.get(`${g.studentId}|${g.skillId}|pre`)!;
    const post = latest.get(`${g.studentId}|${g.skillId}|post`)!;
    const share = g.extra / authors.size;
    stories.push({
      learner: studentName.get(g.studentId) ?? "A student",
      skill: skillName.get(g.skillId) ?? "",
      pre: { correct: pre.correct, total: pre.total },
      post: { correct: post.correct, total: post.total },
      delta: r1(g.delta),
      classAvg: r1(result.classAvgDelta[g.skillId] ?? 0),
      extra: r1(g.extra),
      helpers: [...authors].map((a) => ({
        name: a === "teacher" ? teacherName : (studentName.get(a) ?? "A student"),
        isTeacher: a === "teacher",
        amount: r1(share),
      })),
    });
  }
  // Credited stories first (biggest first), then the ones that show "no extra gain, no credit".
  stories.sort((a, b) => b.extra - a.extra);

  const lift = new Map<string, number>();
  for (const c of result.credits) lift.set(c.helperStudentId, (lift.get(c.helperStudentId) ?? 0) + c.amount);
  const leaders = [...lift.entries()]
    .map(([id, l]) => ({ name: studentName.get(id) ?? "A student", lift: r1(l) }))
    .sort((a, b) => b.lift - a.lift);

  return { pbmOn: unit.rows[0].pbm_on, stories, leaders };
}
