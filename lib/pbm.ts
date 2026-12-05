import "server-only";
import { MASTERY_SCORE } from "./config";
import { query } from "./db";

// PBM tracker (teacher page): one live number per pillar, straight from the data.
// Vision → mission accepted. Knowledge → learning gain. Comparative Advantage → who explains
// vs learns. Motivation → classmates helped. Virtue & Talents → quality of explanations.

export type PbmStats = {
  students: number;
  demoStudents: number;
  vision: { accepted: number };
  knowledge: { measured: number; prePct: number | null; postPct: number | null; gainPts: number | null; improved: number };
  advantage: { explaining: number; learning: number; explainers: number; mentors: number };
  motivation: { helped: number; studentsHelped: number; explanationsWritten: number; challengers: number };
  virtue: { live: number; waiting: number; caught: number; hidden: number };
};

export async function getPbmStats(unitId: string): Promise<PbmStats> {
  const [s] = await query<{ n: number; demo: number; accepted: number }>(
    `SELECT count(*)::int AS n, count(*) FILTER (WHERE is_demo)::int AS demo,
            count(mission_accepted_at)::int AS accepted
       FROM students WHERE unit_id = $1`,
    [unitId],
  );

  // Per student: overall pre and post % (latest attempt per skill and phase).
  const scores = await query<{ pre: string | null; post: string | null }>(
    `WITH latest AS (
       SELECT DISTINCT ON (a.student_id, a.skill_id, a.phase) a.student_id, a.phase, a.correct, a.total
         FROM quiz_attempts a JOIN skills k ON k.id = a.skill_id
        WHERE k.unit_id = $1
        ORDER BY a.student_id, a.skill_id, a.phase, a.taken_at DESC)
     SELECT sum(correct) FILTER (WHERE phase = 'pre')::numeric / NULLIF(sum(total) FILTER (WHERE phase = 'pre'), 0) AS pre,
            sum(correct) FILTER (WHERE phase = 'post')::numeric / NULLIF(sum(total) FILTER (WHERE phase = 'post'), 0) AS post
       FROM latest GROUP BY student_id`,
    [unitId],
  );
  const both = scores.filter((r) => r.pre !== null && r.post !== null).map((r) => ({ pre: Number(r.pre), post: Number(r.post) }));
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  const prePct = avg(both.map((r) => r.pre * 100));
  const postPct = avg(both.map((r) => r.post * 100));

  const [adv] = await query<{ explaining: number; learning: number; explainers: number; mentors: number }>(
    `WITH pre AS (
       SELECT DISTINCT ON (a.student_id, a.skill_id) a.score
         FROM quiz_attempts a JOIN skills k ON k.id = a.skill_id
        WHERE k.unit_id = $1 AND a.phase = 'pre'
        ORDER BY a.student_id, a.skill_id, a.taken_at DESC)
     SELECT (SELECT count(*) FROM pre WHERE score >= $2)::int AS explaining,
            (SELECT count(*) FROM pre WHERE score < $2)::int AS learning,
            (SELECT count(*) FROM levels l JOIN skills k ON k.id = l.skill_id WHERE k.unit_id = $1 AND l.level = 'explainer')::int AS explainers,
            (SELECT count(*) FROM levels l JOIN skills k ON k.id = l.skill_id WHERE k.unit_id = $1 AND l.level = 'mentor')::int AS mentors`,
    [unitId, MASTERY_SCORE],
  );

  const [mot] = await query<{ helped: number; students_helped: number; written: number; challengers: number }>(
    `SELECT (SELECT count(*) FROM explanation_feedback f JOIN explanations e ON e.id = f.explanation_id
               JOIN skills k ON k.id = e.skill_id WHERE k.unit_id = $1 AND f.helped)::int AS helped,
            (SELECT count(DISTINCT f.student_id) FROM explanation_feedback f JOIN explanations e ON e.id = f.explanation_id
               JOIN skills k ON k.id = e.skill_id WHERE k.unit_id = $1 AND f.helped)::int AS students_helped,
            (SELECT count(*) FROM explanations e JOIN skills k ON k.id = e.skill_id
               WHERE k.unit_id = $1 AND NOT e.author_is_teacher)::int AS written,
            (SELECT count(*) FROM explanations e JOIN skills k ON k.id = e.skill_id
               WHERE k.unit_id = $1 AND e.challenger_of IS NOT NULL)::int AS challengers`,
    [unitId],
  );

  const [vir] = await query<{ live: number; waiting: number; caught: number; hidden: number }>(
    `SELECT count(*) FILTER (WHERE e.status = 'live')::int AS live,
            count(*) FILTER (WHERE e.status = 'pending')::int AS waiting,
            count(*) FILTER (WHERE e.check_status = 'possible_error')::int AS caught,
            count(*) FILTER (WHERE e.status IN ('hidden', 'flagged'))::int AS hidden
       FROM explanations e JOIN skills k ON k.id = e.skill_id
      WHERE k.unit_id = $1 AND NOT e.author_is_teacher`,
    [unitId],
  );

  return {
    students: s.n,
    demoStudents: s.demo,
    vision: { accepted: s.accepted },
    knowledge: {
      measured: both.length,
      prePct: prePct === null ? null : Math.round(prePct),
      postPct: postPct === null ? null : Math.round(postPct),
      gainPts: prePct === null || postPct === null ? null : Math.round(postPct - prePct),
      improved: both.filter((r) => r.post > r.pre).length,
    },
    advantage: adv,
    motivation: { helped: mot.helped, studentsHelped: mot.students_helped, explanationsWritten: mot.written, challengers: mot.challengers },
    virtue: vir,
  };
}

export async function acceptMission(studentId: string): Promise<boolean> {
  const rows = await query<{ id: string }>(
    "UPDATE students SET mission_accepted_at = COALESCE(mission_accepted_at, now()) WHERE id = $1 RETURNING id",
    [studentId],
  );
  return rows.length > 0;
}
