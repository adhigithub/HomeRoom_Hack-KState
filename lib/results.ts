import "server-only";
import { MASTERY_SCORE } from "./config";
import { computeCredit, type Level } from "./credit";
import { loadCreditInput } from "./creditStore";
import { getPool, query } from "./db";

// Results page (step 7, teacher): gradebook-style table plus a PBM summary, built from the
// same credit engine (lib/credit.ts, PBM rules) so every number matches the rest of the app.

export type StudentResult = {
  id: string;
  name: string;
  isAI: boolean;
  prePct: number | null;
  postPct: number | null;
  changePts: number | null;
  explained: number; // skills they had mastered on the pre-quiz (their Explain steps)
  learned: number; // skills they missed (their Learn steps)
  credit: number;
  helped: number; // classmates their explanations helped beat the average
  level: Level;
  alert: string | null;
};

export type SkillResult = {
  id: string;
  name: string;
  prePct: number | null;
  postPct: number | null;
  explaining: number;
  learning: number;
  best: { author: string; isTeacher: boolean; readers: number; extra: number; text: string } | null;
};

export type Results = {
  unitId: string;
  topic: string;
  pbmOn: boolean;
  students: StudentResult[];
  skills: SkillResult[];
  totals: {
    students: number;
    finished: number;
    prePct: number | null;
    postPct: number | null;
    gapClosedPct: number | null;
    credit: number;
    alerts: number;
    missionAccepted: number;
    explanationsShared: number;
    errorsCaught: number;
    challenges: number;
    mentors: number;
    explainers: number;
  };
};

const pctOf = (c: number, t: number) => (t ? (c / t) * 100 : null);
const r0 = (x: number | null) => (x === null ? null : Math.round(x));
const r1 = (x: number) => Math.round(x * 10) / 10;
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const LEVEL_ORDER: Level[] = ["learner", "explainer", "mentor"];

export async function getResults(unitId: string): Promise<Results | null> {
  const [unit] = await query<{ topic: string; pbm_on: boolean; teacher_name: string }>(
    "SELECT topic, pbm_on, teacher_name FROM units WHERE id = $1",
    [unitId],
  );
  if (!unit) return null;

  const [students, skills, explanations, activity] = await Promise.all([
    query<{ id: string; display_name: string; is_demo: boolean; mission_accepted_at: Date | null }>(
      "SELECT id, display_name, is_demo, mission_accepted_at FROM students WHERE unit_id = $1 ORDER BY joined_at, id",
      [unitId],
    ),
    query<{ id: string; name: string }>("SELECT id, name FROM skills WHERE unit_id = $1 ORDER BY position, name", [unitId]),
    query<{
      id: string;
      author_student_id: string | null;
      author_is_teacher: boolean;
      text: string;
      status: string;
      check_status: string;
      challenger_of: string | null;
    }>(
      `SELECT e.id, e.author_student_id, e.author_is_teacher, e.text, e.status, e.check_status, e.challenger_of
         FROM explanations e JOIN skills k ON k.id = e.skill_id WHERE k.unit_id = $1`,
      [unitId],
    ),
    query<{ student_id: string; n: number }>(
      `SELECT s.id AS student_id,
              ((SELECT count(*) FROM views v WHERE v.student_id = s.id)
             + (SELECT count(*) FROM explanations e WHERE e.author_student_id = s.id)
             + (SELECT count(*) FROM explanation_feedback f WHERE f.student_id = s.id))::int AS n
         FROM students s WHERE s.unit_id = $1`,
      [unitId],
    ),
  ]);

  // The engine, with PBM rules (the results tell the PBM story even if the switch is off).
  const input = await loadCreditInput(getPool(), unitId, true);
  const engine = computeCredit(input);

  // Latest attempt per student, skill and phase.
  const latest = new Map<string, { correct: number; total: number }>();
  const seen = new Map<string, Date>();
  for (const a of input.attempts) {
    const k = `${a.studentId}|${a.skillId}|${a.phase}`;
    const t = seen.get(k);
    if (!t || t < a.takenAt) {
      seen.set(k, a.takenAt);
      latest.set(k, { correct: a.correct, total: a.total });
    }
  }
  const sumPhase = (studentId: string, phase: "pre" | "post") => {
    let c = 0;
    let t = 0;
    for (const sk of skills) {
      const a = latest.get(`${studentId}|${sk.id}|${phase}`);
      if (a) {
        c += a.correct;
        t += a.total;
      }
    }
    return t ? { c, t } : null;
  };

  const creditBy = new Map<string, number>();
  const helpedBy = new Map<string, Set<string>>();
  for (const c of engine.credits) {
    creditBy.set(c.helperStudentId, (creditBy.get(c.helperStudentId) ?? 0) + c.amount);
    if (c.learnerStudentId) {
      if (!helpedBy.has(c.helperStudentId)) helpedBy.set(c.helperStudentId, new Set());
      helpedBy.get(c.helperStudentId)!.add(c.learnerStudentId);
    }
  }
  const levelBy = new Map<string, Level>();
  for (const l of engine.levels) {
    const cur = levelBy.get(l.studentId) ?? "learner";
    if (LEVEL_ORDER.indexOf(l.level) > LEVEL_ORDER.indexOf(cur)) levelBy.set(l.studentId, l.level);
  }
  const activityBy = new Map(activity.map((a) => [a.student_id, a.n]));

  const studentRows: StudentResult[] = students.map((s) => {
    const pre = sumPhase(s.id, "pre");
    const post = sumPhase(s.id, "post");
    const prePct = pre ? pctOf(pre.c, pre.t) : null;
    const postPct = post ? pctOf(post.c, post.t) : null;
    let explained = 0;
    let learned = 0;
    for (const sk of skills) {
      const a = latest.get(`${s.id}|${sk.id}|pre`);
      if (!a) continue;
      if (a.correct / a.total >= MASTERY_SCORE) explained += 1;
      else learned += 1;
    }
    const change = prePct !== null && postPct !== null ? postPct - prePct : null;

    // Plain-language alerts, most urgent first (HomeRoom.md §15: redpen text, not backgrounds).
    let alert: string | null = null;
    if (change !== null && change < 0) alert = "Scored lower on the post-quiz";
    else if (change !== null && change === 0 && (postPct ?? 0) < MASTERY_SCORE * 100) alert = "No improvement";
    else if (pre && !post && (activityBy.get(s.id) ?? 0) === 0) alert = "Quiet: hasn't read or explained anything";
    else if (!pre) alert = "Hasn't taken the pre-quiz";
    else if (!post) alert = "Hasn't taken the post-quiz";

    return {
      id: s.id,
      name: s.display_name,
      isAI: s.is_demo,
      prePct: r0(prePct),
      postPct: r0(postPct),
      changePts: r0(change),
      explained,
      learned,
      credit: r1(creditBy.get(s.id) ?? 0),
      helped: helpedBy.get(s.id)?.size ?? 0,
      level: levelBy.get(s.id) ?? "learner",
      alert,
    };
  });
  // Biggest improvement first; students without results last.
  studentRows.sort((a, b) => (b.changePts ?? -1e9) - (a.changePts ?? -1e9) || a.name.localeCompare(b.name));

  const nameOf = new Map(students.map((s) => [s.id, s.display_name]));
  const explById = new Map(explanations.map((e) => [e.id, e]));
  const skillRows: SkillResult[] = skills.map((sk) => {
    const pres: number[] = [];
    const posts: number[] = [];
    let explaining = 0;
    let learning = 0;
    for (const s of students) {
      const a = latest.get(`${s.id}|${sk.id}|pre`);
      const b = latest.get(`${s.id}|${sk.id}|post`);
      if (a) {
        pres.push((a.correct / a.total) * 100);
        if (a.correct / a.total >= MASTERY_SCORE) explaining += 1;
        else learning += 1;
      }
      if (b) posts.push((b.correct / b.total) * 100);
    }
    // "Most helpful": the engine's #1 for this skill, if anyone has read it yet.
    const top = engine.rankings.find((r) => r.skillId === sk.id && r.rank === 1 && r.readers > 0);
    const e = top ? explById.get(top.explanationId) : undefined;
    return {
      id: sk.id,
      name: sk.name,
      prePct: r0(avg(pres)),
      postPct: r0(avg(posts)),
      explaining,
      learning,
      best:
        top && e
          ? {
              author: e.author_is_teacher ? unit.teacher_name || "Teacher" : (nameOf.get(e.author_student_id ?? "") ?? "A student"),
              isTeacher: e.author_is_teacher,
              readers: top.readers,
              extra: r1(top.liftSum / Math.max(top.readers, 1)),
              text: e.text,
            }
          : null,
    };
  });

  const both = studentRows.filter((s) => s.prePct !== null && s.postPct !== null);
  const withGap = both.filter((s) => (s.prePct ?? 100) < 100);
  const studentExpl = explanations.filter((e) => !e.author_is_teacher);

  return {
    unitId,
    topic: unit.topic,
    pbmOn: unit.pbm_on,
    students: studentRows,
    skills: skillRows,
    totals: {
      students: students.length,
      finished: studentRows.filter((s) => s.postPct !== null).length,
      prePct: r0(avg(both.map((s) => s.prePct!))),
      postPct: r0(avg(both.map((s) => s.postPct!))),
      gapClosedPct: r0(avg(withGap.map((s) => Math.max(0, (s.postPct! - s.prePct!) / (100 - s.prePct!)) * 100))),
      credit: r1(engine.credits.reduce((n, c) => n + c.amount, 0)),
      alerts: studentRows.filter((s) => s.alert).length,
      missionAccepted: students.filter((s) => s.mission_accepted_at).length,
      explanationsShared: studentExpl.filter((e) => e.status !== "hidden").length,
      errorsCaught: studentExpl.filter((e) => e.check_status === "possible_error").length,
      challenges: studentExpl.filter((e) => e.challenger_of).length,
      mentors: studentRows.filter((s) => s.level === "mentor").length,
      explainers: studentRows.filter((s) => s.level === "explainer").length,
    },
  };
}
