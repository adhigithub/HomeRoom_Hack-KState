import "server-only";
import type { Pool, PoolClient } from "pg";
import { z } from "zod";
import { generateJson } from "./ai";
import { recomputeUnitCredit } from "./creditStore";
import { getPool } from "./db";
import { pickNextMission } from "./nextMission";

// "Add demo classmates" for the teacher (makes the app demo-able with one phone).
// Three demo students, each strong in one skill, with real AI-written explanations.
// Per skill, the HomeRoom.md §11 story plays out:
//   - the strong student's explanation is live; the teacher's is live too;
//   - one classmate reads the student's explanation and improves a lot;
//   - another reads only the teacher's and improves a little;
//   - a third explanation has a deliberate mistake and waits for review (the error check).
// Then the credit engine runs, so with PBM on the student's explanation outranks the
// teacher's and its author earns credit; with PBM off the teacher's is pinned first.
// Demo rows are marked (students.is_demo, explanations.is_demo), so removal is two DELETEs.

const DEMO_NAMES = ["Priya", "Marcus", "Lena"];

const DemoSchema = z.object({
  explanations: z.array(
    z.object({
      clear: z.string().trim().min(40),
      teacher: z.string().trim().min(40),
      mistaken: z.string().trim().min(40),
      mistake: z.string().trim().min(5).max(200),
    }),
  ),
});

const SYSTEM = `You write sample explanations for HomeRoom, a peer-learning classroom app.
Plain and brief: 2-4 sentences. No emojis.
Write math as LaTeX inside \\( ... \\); never use $ for math.`;

function demoPrompt(topic: string, grade: string, skills: string[]) {
  return `Topic: ${topic} (${grade}).
For each skill below, in the same order, write:
- clear: a correct explanation a student who mastered it would give a classmate: friendly, concrete,
  with a quick example or a tip about where people slip.
- teacher: a correct but textbook-style explanation a teacher might post: formal definition first.
- mistaken: a student explanation with ONE realistic mistake students commonly make on this skill.
  The mistake must really be wrong (check it), and stated confidently, as a student would.
- mistake: one short sentence naming that mistake, e.g. "The derivative must be squared."
Skills:
${skills.map((s, i) => `${i + 1}. ${s}`).join("\n")}
Return exactly ${skills.length} items in "explanations".`;
}

async function deleteDemoRows(db: Pool | PoolClient, unitId: string) {
  // Teacher demo explanations first (not tied to a demo student), then the demo students:
  // ON DELETE CASCADE takes their explanations, views, feedback, quiz attempts, levels and credits.
  await db.query(
    "DELETE FROM explanations e USING skills k WHERE e.skill_id = k.id AND k.unit_id = $1 AND e.is_demo",
    [unitId],
  );
  await db.query(
    `UPDATE units SET next_mission = NULL, next_mission_by = NULL, next_mission_at = NULL, next_mission_tx = NULL
      WHERE id = $1 AND next_mission_by IN (SELECT id FROM students WHERE unit_id = $1 AND is_demo)`,
    [unitId],
  );
  const res = await db.query("DELETE FROM students WHERE unit_id = $1 AND is_demo", [unitId]);
  return res.rowCount ?? 0;
}

export async function removeDemoData(unitId: string): Promise<number> {
  const removed = await deleteDemoRows(getPool(), unitId);
  await recomputeUnitCredit(unitId); // real students' credit and levels without the demo
  return removed;
}

export async function addDemoData(unitId: string): Promise<{ students: number; explanations: number }> {
  const pool = getPool();
  const unit = await pool.query<{ topic: string; grade: string }>("SELECT topic, grade FROM units WHERE id = $1", [unitId]);
  if (!unit.rows[0]) throw new Error("Unit not found.");
  const skills = (
    await pool.query<{ id: string; name: string; pre: number; post: number }>(
      `SELECT k.id, k.name,
              count(*) FILTER (WHERE q.phase = 'pre')::int AS pre,
              count(*) FILTER (WHERE q.phase = 'post')::int AS post
         FROM skills k LEFT JOIN questions q ON q.skill_id = k.id
        WHERE k.unit_id = $1 GROUP BY k.id ORDER BY k.position, k.name`,
      [unitId],
    )
  ).rows;
  if (skills.length === 0) throw new Error("This unit has no skills yet.");

  // AI first, so a failure leaves the database untouched.
  const { topic, grade } = unit.rows[0];
  const ai = await generateJson(DemoSchema, demoPrompt(topic, grade, skills.map((s) => s.name)), {
    system: SYSTEM,
    temperature: 0.7,
    // Medium: at low, the "mistaken" version sometimes wasn't actually wrong.
    thinking: "medium",
  });
  if (ai.explanations.length < skills.length) throw new Error("The AI returned too few explanations.");

  const client = await pool.connect();
  let explanations = 0;
  try {
    await client.query("BEGIN");
    await deleteDemoRows(client, unitId);

    const ids: string[] = [];
    for (const name of DEMO_NAMES) {
      const r = await client.query<{ id: string }>(
        `INSERT INTO students (unit_id, display_name, is_demo, mission_accepted_at, joined_at)
         VALUES ($1, $2, true, now() - interval '20 minutes', now() - interval '25 minutes') RETURNING id`,
        [unitId, name],
      );
      ids.push(r.rows[0].id);
    }

    const insertExplanation = async (v: {
      skillId: string;
      authorId: string | null;
      text: string;
      status: "live" | "pending";
      checkReason?: string;
      challengerOf?: string;
      upvotes?: number;
      minutesAgo: number;
    }) => {
      const r = await client.query<{ id: string }>(
        `INSERT INTO explanations (skill_id, author_student_id, author_is_teacher, text, status,
                                   check_status, check_reason, challenger_of, upvotes, is_demo, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, true, now() - make_interval(mins => $10))
         RETURNING id`,
        [
          v.skillId,
          v.authorId,
          v.authorId === null,
          v.text,
          v.status,
          v.checkReason ? "possible_error" : "ok",
          v.checkReason ?? null,
          v.challengerOf ?? null,
          v.upvotes ?? 0,
          v.minutesAgo,
        ],
      );
      explanations += 1;
      return r.rows[0].id;
    };
    const attempt = (sid: string, skillId: string, phase: "pre" | "post", correct: number, total: number, minutesAgo: number) =>
      client.query(
        `INSERT INTO quiz_attempts (student_id, skill_id, phase, correct, total, score, taken_at)
         VALUES ($1, $2, $3, $4, $5, $6, now() - make_interval(mins => $7))`,
        [sid, skillId, phase, correct, total, correct / total, minutesAgo],
      );
    const read = async (explanationId: string, sid: string, helped: boolean, minutesAgo: number) => {
      await client.query(
        "INSERT INTO views (explanation_id, student_id, opened_at) VALUES ($1, $2, now() - make_interval(mins => $3))",
        [explanationId, sid, minutesAgo],
      );
      await client.query(
        "INSERT INTO explanation_feedback (explanation_id, student_id, helped, created_at) VALUES ($1, $2, $3, now() - make_interval(mins => $4))",
        [explanationId, sid, helped, minutesAgo],
      );
    };

    for (const [k, skill] of skills.entries()) {
      const ex = ai.explanations[k];
      const preTotal = Math.max(skill.pre, 1);
      const postTotal = Math.max(skill.post, 1);
      const preLow = Math.floor(preTotal / 3);
      const postLow = Math.round((preLow / preTotal) * postTotal);

      // Roles per skill: expert explains it, peerReader learns from the expert,
      // teacherReader learns from the teacher's explanation only. Priya (ids[0]) explains
      // skills 1 and 3 and learns skill 2 from Marcus, so she masters everything and earns
      // enough credit to reach Mentor (then picks the next mission, below).
      const [priya, marcus, lena] = ids;
      const [expert, peerReader, teacherReader] =
        k % 3 === 0 ? [priya, marcus, lena] : k % 3 === 1 ? [marcus, priya, lena] : [priya, lena, marcus];

      const clearId = await insertExplanation({ skillId: skill.id, authorId: expert, text: ex.clear, status: "live", upvotes: 2, minutesAgo: 18 });
      const teacherId = await insertExplanation({ skillId: skill.id, authorId: null, text: ex.teacher, status: "live", upvotes: 3, minutesAgo: 19 });
      // On the first skill the mistaken one is a challenge ("I can explain this better")
      // that went wrong: Knowledge (challenge) and Virtue & Talents (the check catches it).
      await insertExplanation({
        skillId: skill.id,
        authorId: peerReader,
        text: ex.mistaken,
        status: "pending",
        checkReason: ex.mistake,
        challengerOf: k === 0 ? clearId : undefined,
        minutesAgo: 10,
      });

      await attempt(expert, skill.id, "pre", preTotal, preTotal, 22);
      await attempt(expert, skill.id, "post", postTotal, postTotal, 2);

      await attempt(peerReader, skill.id, "pre", preLow, preTotal, 22);
      if (k === 0) await read(clearId, peerReader, false, 14); // honest "still confused" first (Humility)
      await read(clearId, peerReader, true, 12);
      await attempt(peerReader, skill.id, "post", postTotal, postTotal, 2); // big gain

      await attempt(teacherReader, skill.id, "pre", preLow, preTotal, 22);
      await read(teacherId, teacherReader, true, 12); // felt helped (activity)…
      await attempt(teacherReader, skill.id, "post", Math.min(postTotal, postLow + (postTotal >= 3 ? 1 : 0)), postTotal, 2); // …small gain
    }

    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }

  // Credits, rankings and levels from the new data (with the unit's current PBM setting).
  await recomputeUnitCredit(unitId);

  // If Priya reached Mentor, she uses her earned decision right: pick the next mission.
  const priyaId = (
    await pool.query<{ id: string }>(
      "SELECT id FROM students WHERE unit_id = $1 AND is_demo AND display_name = $2",
      [unitId, DEMO_NAMES[0]],
    )
  ).rows[0]?.id;
  if (priyaId) await pickNextMission(priyaId, 0).catch(() => {});
  return { students: DEMO_NAMES.length, explanations };
}
