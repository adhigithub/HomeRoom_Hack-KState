// Credit engine (step 6, HomeRoom.md §5). Pure: rows in → credits, rankings, levels out.
// No database or Next imports here, so it can be unit-tested (lib/credit.test.ts).
//
// Gains are measured in quiz questions: a skill's gain is (post correct − pre correct).
// So "+2.0 lift" means "2 more questions right than the class average".

import { EXPLAINER_MIN_CREDITS, MASTERY_SCORE, mentorMinCredits } from "./config";

export type Level = "learner" | "explainer" | "mentor";

export type AttemptRow = {
  studentId: string;
  skillId: string;
  phase: "pre" | "post";
  correct: number;
  total: number;
  takenAt: Date;
};

export type ExplanationRow = {
  id: string;
  skillId: string;
  authorStudentId: string | null; // null = teacher
  authorIsTeacher: boolean;
  status: "pending" | "live" | "flagged" | "hidden";
  upvotes: number;
  createdAt: Date;
};

export type ViewRow = { explanationId: string; studentId: string; openedAt: Date };

export type CreditInput = {
  studentIds: string[];
  skillIds: string[];
  attempts: AttemptRow[];
  explanations: ExplanationRow[];
  views: ViewRow[];
  pbm: boolean;
};

/** One learner's measured gain on one skill. */
export type Gain = {
  studentId: string;
  skillId: string;
  delta: number; // post correct − pre correct
  extra: number; // max(0, delta − class average delta)
};

/** Credit to a helper for one learner on one skill. With PBM off, learnerStudentId is null (upvotes). */
export type Credit = {
  helperStudentId: string;
  learnerStudentId: string | null;
  skillId: string;
  amount: number;
};

export type Ranking = {
  explanationId: string;
  skillId: string;
  rank: number; // 1 = top, per skill
  score: number; // PBM on: explanation_score (§5.2). PBM off: upvotes.
  readers: number; // counted readers (opened before their post-quiz, both quizzes taken)
  liftSum: number; // sum of readers' extra gain
};

export type LevelRow = { studentId: string; skillId: string; level: Level };

export type CreditResult = {
  pbm: boolean;
  classAvgDelta: Record<string, number>; // per skill
  gains: Gain[];
  credits: Credit[];
  rankings: Ranking[];
  levels: LevelRow[];
};

const TEACHER = "__teacher__";
const key = (a: string, b: string) => `${a}|${b}`;

/** Rankable on the board: live first; flagged stay visible but earn nothing and sink. */
const isRankable = (e: ExplanationRow) => e.status === "live" || e.status === "flagged";

export function computeCredit(input: CreditInput): CreditResult {
  const { studentIds, skillIds, attempts, explanations, views, pbm } = input;
  const students = new Set(studentIds);

  // Latest attempt per (student, skill, phase); one per phase is enforced on submit.
  const pre = new Map<string, AttemptRow>();
  const post = new Map<string, AttemptRow>();
  for (const a of attempts) {
    if (!students.has(a.studentId)) continue;
    const m = a.phase === "pre" ? pre : post;
    const k = key(a.studentId, a.skillId);
    const prev = m.get(k);
    if (!prev || prev.takenAt < a.takenAt) m.set(k, a);
  }

  // §5.1 gains and class average, per skill, over students who took both quizzes.
  const gains: Gain[] = [];
  const gainByKey = new Map<string, Gain>();
  const classAvgDelta: Record<string, number> = {};
  for (const skillId of skillIds) {
    const rows: Gain[] = [];
    for (const studentId of studentIds) {
      const p = pre.get(key(studentId, skillId));
      const q = post.get(key(studentId, skillId));
      // Compare percentages, expressed in post-quiz questions. Equals (post correct − pre
      // correct) when both quizzes have the same number of questions on the skill.
      if (p && q) {
        const delta = (q.correct / q.total - p.correct / p.total) * q.total;
        rows.push({ studentId, skillId, delta, extra: 0 });
      }
    }
    const avg = rows.length ? rows.reduce((n, r) => n + r.delta, 0) / rows.length : 0;
    classAvgDelta[skillId] = avg;
    for (const r of rows) {
      r.extra = Math.max(0, r.delta - avg);
      gains.push(r);
      gainByKey.set(key(r.studentId, r.skillId), r);
    }
  }

  const explById = new Map(explanations.map((e) => [e.id, e]));
  const authorOf = (e: ExplanationRow) => (e.authorIsTeacher ? TEACHER : e.authorStudentId!);

  // Which explanations each learner opened, per skill, before their post-quiz.
  // Own explanations and non-live ones (flagged/hidden/pending) don't count.
  const openedByLearnerSkill = new Map<string, Set<string>>(); // learner|skill -> explanation ids
  for (const v of views) {
    const e = explById.get(v.explanationId);
    if (!e || e.status !== "live") continue;
    if (!e.authorIsTeacher && e.authorStudentId === v.studentId) continue;
    const q = post.get(key(v.studentId, e.skillId));
    if (!q || v.openedAt >= q.takenAt) continue;
    if (!gainByKey.has(key(v.studentId, e.skillId))) continue;
    const k = key(v.studentId, e.skillId);
    if (!openedByLearnerSkill.has(k)) openedByLearnerSkill.set(k, new Set());
    openedByLearnerSkill.get(k)!.add(e.id);
  }

  // ---- Credits ----
  const credits: Credit[] = [];
  if (pbm) {
    // §5.1: each learner's extra gain is split evenly across the distinct helpers they read.
    for (const [k, explIds] of openedByLearnerSkill) {
      const gain = gainByKey.get(k)!;
      if (gain.extra <= 0) continue;
      const helpers = new Set([...explIds].map((id) => authorOf(explById.get(id)!)));
      const share = gain.extra / helpers.size;
      for (const h of helpers) {
        if (h === TEACHER) continue; // teachers can help, but don't get a ledger
        credits.push({
          helperStudentId: h,
          learnerStudentId: gain.studentId,
          skillId: gain.skillId,
          amount: share,
        });
      }
    }
  } else {
    // PBM off (classrooms today): credit = upvotes on your live explanations.
    for (const e of explanations) {
      if (e.authorIsTeacher || !e.authorStudentId || e.status !== "live" || e.upvotes <= 0) continue;
      credits.push({ helperStudentId: e.authorStudentId, learnerStudentId: null, skillId: e.skillId, amount: e.upvotes });
    }
  }

  // ---- Rankings (§5.2 / §5.4) ----
  const readerStats = new Map<string, { readers: number; liftSum: number }>();
  for (const [k, explIds] of openedByLearnerSkill) {
    const gain = gainByKey.get(k)!;
    for (const id of explIds) {
      const s = readerStats.get(id) ?? { readers: 0, liftSum: 0 };
      s.readers += 1;
      s.liftSum += gain.extra;
      readerStats.set(id, s);
    }
  }

  const rankings: Ranking[] = [];
  for (const skillId of skillIds) {
    const rows = explanations
      .filter((e) => e.skillId === skillId && isRankable(e))
      .map((e) => {
        const s = readerStats.get(e.id) ?? { readers: 0, liftSum: 0 };
        const flagged = e.status === "flagged";
        const score = pbm ? (flagged ? 0 : (s.liftSum + 1) / (s.readers + 2)) : e.upvotes;
        return { e, flagged, score, ...s };
      });
    rows.sort((a, b) => {
      if (a.flagged !== b.flagged) return a.flagged ? 1 : -1;
      if (!pbm && a.e.authorIsTeacher !== b.e.authorIsTeacher) return a.e.authorIsTeacher ? -1 : 1;
      if (b.score !== a.score) return b.score - a.score;
      if (pbm && b.readers !== a.readers) return b.readers - a.readers;
      return a.e.createdAt.getTime() - b.e.createdAt.getTime();
    });
    rows.forEach((r, i) =>
      rankings.push({
        explanationId: r.e.id,
        skillId,
        rank: i + 1,
        score: r.score,
        readers: r.readers,
        liftSum: r.liftSum,
      }),
    );
  }

  // ---- Levels (§5.3). PBM off: authority is fixed by role, so everyone is a Learner. ----
  const levels: LevelRow[] = [];
  if (!pbm) {
    for (const studentId of studentIds)
      for (const skillId of skillIds) levels.push({ studentId, skillId, level: "learner" });
  } else {
    const creditBySkill = new Map<string, number>();
    const creditTotal = new Map<string, number>();
    for (const c of credits) {
      const k = key(c.helperStudentId, c.skillId);
      creditBySkill.set(k, (creditBySkill.get(k) ?? 0) + c.amount);
      creditTotal.set(c.helperStudentId, (creditTotal.get(c.helperStudentId) ?? 0) + c.amount);
    }
    const flaggedOn = new Set(
      explanations
        .filter((e) => e.status === "flagged" && e.authorStudentId)
        .map((e) => key(e.authorStudentId!, e.skillId)),
    );
    // Mastery uses the latest quiz on the skill (post if taken, else pre).
    const mastered = (studentId: string, skillId: string) => {
      const a = post.get(key(studentId, skillId)) ?? pre.get(key(studentId, skillId));
      return !!a && a.correct / a.total >= MASTERY_SCORE;
    };

    // The bar scales with the students who took both quizzes (the class that was measured).
    const mentorBar = mentorMinCredits(new Set(gains.map((g) => g.studentId)).size);
    for (const studentId of studentIds) {
      const anyFlag = skillIds.some((k) => flaggedOn.has(key(studentId, k)));
      const isMentor =
        skillIds.length > 0 &&
        !anyFlag &&
        skillIds.every((k) => mastered(studentId, k)) &&
        (creditTotal.get(studentId) ?? 0) >= mentorBar;

      for (const skillId of skillIds) {
        let level: Level = "learner";
        if (!flaggedOn.has(key(studentId, skillId))) {
          if (isMentor) level = "mentor";
          else if (
            mastered(studentId, skillId) ||
            (creditBySkill.get(key(studentId, skillId)) ?? 0) >= EXPLAINER_MIN_CREDITS
          )
            level = "explainer";
        }
        levels.push({ studentId, skillId, level });
      }
    }
  }

  return { pbm, classAvgDelta, gains, credits, rankings, levels };
}

/** Total credit per helper, across skills and learners. */
export function totalsByHelper(credits: Credit[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const c of credits) out.set(c.helperStudentId, (out.get(c.helperStudentId) ?? 0) + c.amount);
  return out;
}
