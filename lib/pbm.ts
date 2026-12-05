import "server-only";
import { MASTERY_SCORE } from "./config";
import { query } from "./db";

// PBM tracker (teacher page). One row per dimension of Koch's Principle Based Management,
// each measured the way Koch describes the dimension (principlebasedmanagement.com,
// "Five Dimensions", read 2026-12-05):
//   Vision: "Closing Gaps", creating value for others → share of missed points the class recovered.
//   Virtue & Talents: "contribution motivated", values → who contributed; honesty and accuracy.
//   Knowledge: challenge, measures, sharing → explanations shared, challenged, tested by results.
//   Comparative Advantage: division of labor, decision rights → explain vs learn, earned levels.
//   Motivation: "reward value creation, not activities" → the credit engine's credits
//     (lib/credit.ts: a reader's gain above the class average, split among the helpers they read).

export type PbmStats = {
  students: number;
  demoStudents: number;
  vision: { accepted: number; measured: number; prePct: number | null; postPct: number | null; gapClosedPct: number | null };
  virtue: { contributors: number; caught: number; waiting: number; honestConfused: number };
  knowledge: { shared: number; challenged: number; tested: number };
  advantage: { explaining: number; learning: number; explainers: number; mentors: number };
  motivation: { pbmOn: boolean; lift: number; earners: number; gotItTaps: number };
};

const round = (x: number | null) => (x === null ? null : Math.round(x));
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

// Latest attempt per student, skill and phase, for this unit.
const LATEST = `
  latest AS (
    SELECT DISTINCT ON (a.student_id, a.skill_id, a.phase)
           a.student_id, a.skill_id, a.phase, a.correct, a.total, a.score, a.taken_at
      FROM quiz_attempts a JOIN skills k ON k.id = a.skill_id
     WHERE k.unit_id = $1
     ORDER BY a.student_id, a.skill_id, a.phase, a.taken_at DESC)`;

export async function getPbmStats(unitId: string): Promise<PbmStats> {
  const [s] = await query<{ n: number; demo: number; accepted: number }>(
    `SELECT count(*)::int AS n, count(*) FILTER (WHERE is_demo)::int AS demo,
            count(mission_accepted_at)::int AS accepted
       FROM students WHERE unit_id = $1`,
    [unitId],
  );

  // Vision: per student, overall pre and post %, and how much of the gap they closed.
  const perStudent = await query<{ pre: string | null; post: string | null }>(
    `WITH ${LATEST}
     SELECT sum(correct) FILTER (WHERE phase = 'pre')::numeric / NULLIF(sum(total) FILTER (WHERE phase = 'pre'), 0) AS pre,
            sum(correct) FILTER (WHERE phase = 'post')::numeric / NULLIF(sum(total) FILTER (WHERE phase = 'post'), 0) AS post
       FROM latest GROUP BY student_id`,
    [unitId],
  );
  const both = perStudent
    .filter((r) => r.pre !== null && r.post !== null)
    .map((r) => ({ pre: Number(r.pre), post: Number(r.post) }));
  const withGap = both.filter((r) => r.pre < 1);
  const gapClosed = avg(withGap.map((r) => Math.max(0, (r.post - r.pre) / (1 - r.pre)) * 100));

  // Virtue & Talents, Knowledge, Motivation share one pass over explanations.
  const [e] = await query<{
    contributors: number;
    caught: number;
    waiting: number;
    honest_confused: number;
    shared: number;
    challenged: number;
    tested: number;
    got_it: number;
  }>(
    `WITH ${LATEST},
     ex AS (SELECT e.* FROM explanations e JOIN skills k ON k.id = e.skill_id
             WHERE k.unit_id = $1 AND NOT e.author_is_teacher),
     tested AS (
       SELECT DISTINCT ex.id
         FROM ex
         JOIN views v ON v.explanation_id = ex.id AND v.student_id <> ex.author_student_id
         JOIN latest post ON post.student_id = v.student_id AND post.skill_id = ex.skill_id AND post.phase = 'post'
        WHERE v.opened_at < post.taken_at),
     fb AS (SELECT f.* FROM explanation_feedback f JOIN ex ON ex.id = f.explanation_id)
     SELECT (SELECT count(DISTINCT author_student_id) FROM ex WHERE status <> 'hidden')::int AS contributors,
            (SELECT count(*) FROM ex WHERE check_status = 'possible_error')::int AS caught,
            (SELECT count(*) FROM ex WHERE status = 'pending')::int AS waiting,
            (SELECT count(*) FROM fb WHERE NOT helped)::int AS honest_confused,
            (SELECT count(*) FROM ex WHERE status <> 'hidden')::int AS shared,
            (SELECT count(*) FROM ex WHERE challenger_of IS NOT NULL)::int AS challenged,
            (SELECT count(*) FROM tested)::int AS tested,
            (SELECT count(*) FROM fb WHERE helped)::int AS got_it`,
    [unitId],
  );

  // Written by the credit engine (lib/creditStore.ts) after each post-quiz, flag and PBM flip.
  const [cr] = await query<{ pbm_on: boolean; lift: string | null; earners: number }>(
    `SELECT u.pbm_on,
            (SELECT sum(amount) FROM credits WHERE unit_id = u.id) AS lift,
            (SELECT count(DISTINCT helper_student_id) FROM credits WHERE unit_id = u.id)::int AS earners
       FROM units u WHERE u.id = $1`,
    [unitId],
  );

  const [adv] = await query<{ explaining: number; learning: number; explainers: number; mentors: number }>(
    `WITH ${LATEST}
     SELECT (SELECT count(*) FROM latest WHERE phase = 'pre' AND score >= $2)::int AS explaining,
            (SELECT count(*) FROM latest WHERE phase = 'pre' AND score < $2)::int AS learning,
            -- Students, not (student, skill) rows: a Mentor is a Mentor on every skill.
            (SELECT count(DISTINCT l.student_id) FROM levels l JOIN skills k ON k.id = l.skill_id
              WHERE k.unit_id = $1 AND l.level = 'explainer'
                AND NOT EXISTS (SELECT 1 FROM levels m JOIN skills mk ON mk.id = m.skill_id
                                 WHERE mk.unit_id = $1 AND m.student_id = l.student_id AND m.level = 'mentor'))::int AS explainers,
            (SELECT count(DISTINCT l.student_id) FROM levels l JOIN skills k ON k.id = l.skill_id
              WHERE k.unit_id = $1 AND l.level = 'mentor')::int AS mentors`,
    [unitId, MASTERY_SCORE],
  );

  return {
    students: s.n,
    demoStudents: s.demo,
    vision: {
      accepted: s.accepted,
      measured: both.length,
      prePct: round(avg(both.map((r) => r.pre * 100))),
      postPct: round(avg(both.map((r) => r.post * 100))),
      gapClosedPct: round(gapClosed),
    },
    virtue: { contributors: e.contributors, caught: e.caught, waiting: e.waiting, honestConfused: e.honest_confused },
    knowledge: { shared: e.shared, challenged: e.challenged, tested: e.tested },
    advantage: adv,
    motivation: {
      pbmOn: cr?.pbm_on ?? true,
      lift: Math.round(Number(cr?.lift ?? 0) * 10) / 10,
      earners: cr?.earners ?? 0,
      gotItTaps: e.got_it,
    },
  };
}

export async function acceptMission(studentId: string): Promise<boolean> {
  const rows = await query<{ id: string }>(
    "UPDATE students SET mission_accepted_at = COALESCE(mission_accepted_at, now()) WHERE id = $1 RETURNING id",
    [studentId],
  );
  return rows.length > 0;
}
