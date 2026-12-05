import "server-only";
import { z } from "zod";
import { generateJson } from "./ai";
import { getPool } from "./db";

// "Add demo data" for the teacher (makes the app demo-able with one phone):
// three demo classmates, each strong in one skill, with real AI-written explanations,
// quiz scores and "Got it" taps so the board and the PBM tracker have something to show.
// Each skill also gets one explanation with a deliberate mistake, waiting for review,
// to show the error check. Everything hangs off students.is_demo, so removing it is one DELETE.

const DEMO_NAMES = ["Priya", "Marcus", "Lena"];

const DemoSchema = z.object({
  explanations: z.array(
    z.object({
      clear: z.string().trim().min(40),
      mistaken: z.string().trim().min(40),
      mistake: z.string().trim().min(5).max(200),
    }),
  ),
});

const SYSTEM = `You write sample student explanations for HomeRoom, a peer-learning classroom app.
Sound like a real student talking to a classmate: plain, friendly, 2-4 sentences. No emojis.
Write math as LaTeX inside \\( ... \\); never use $ for math.`;

function demoPrompt(topic: string, grade: string, skills: string[]) {
  return `Topic: ${topic} (${grade}).
For each skill below, in the same order, write:
- clear: a correct, helpful explanation a student who mastered it would give.
- mistaken: an explanation with ONE realistic mistake students commonly make on this skill.
  The mistake must really be wrong (check it), and stated confidently, as a student would.
- mistake: one short sentence naming that mistake, e.g. "The derivative must be squared."
Skills:
${skills.map((s, i) => `${i + 1}. ${s}`).join("\n")}
Return exactly ${skills.length} items in "explanations".`;
}

export async function removeDemoData(unitId: string): Promise<number> {
  // ON DELETE CASCADE takes their explanations, views, feedback, quiz attempts and levels.
  const res = await getPool().query("DELETE FROM students WHERE unit_id = $1 AND is_demo", [unitId]);
  return res.rowCount ?? 0;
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
  try {
    await client.query("BEGIN");
    await client.query("DELETE FROM students WHERE unit_id = $1 AND is_demo", [unitId]);

    const ids: string[] = [];
    for (const name of DEMO_NAMES) {
      const r = await client.query<{ id: string }>(
        `INSERT INTO students (unit_id, display_name, is_demo, mission_accepted_at, joined_at)
         VALUES ($1, $2, true, now() - interval '20 minutes', now() - interval '25 minutes') RETURNING id`,
        [unitId, name],
      );
      ids.push(r.rows[0].id);
    }

    // Student i is strong in skill i (mod 3). Everyone else learns it.
    const strong = (studentIdx: number, skillIdx: number) => skillIdx % ids.length === studentIdx;
    let explanations = 0;

    for (const [k, skill] of skills.entries()) {
      const ex = ai.explanations[k];
      const expert = k % ids.length;
      const slipper = (k + 1) % ids.length;

      await client.query(
        "INSERT INTO levels (student_id, skill_id, level) VALUES ($1, $2, $3) ON CONFLICT (student_id, skill_id) DO UPDATE SET level = EXCLUDED.level",
        [ids[expert], skill.id, k === 0 ? "mentor" : "explainer"],
      );
      const clear = await client.query<{ id: string }>(
        `INSERT INTO explanations (skill_id, author_student_id, text, status, check_status, created_at)
         VALUES ($1, $2, $3, 'live', 'ok', now() - interval '15 minutes') RETURNING id`,
        [skill.id, ids[expert], ex.clear],
      );
      // On the first skill the mistaken one is a challenge ("I can explain this better") that
      // went wrong: Knowledge (challenge) and Virtue & Talents (the check catches it) in one.
      await client.query(
        `INSERT INTO explanations (skill_id, author_student_id, text, status, check_status, check_reason, challenger_of, created_at)
         VALUES ($1, $2, $3, 'pending', 'possible_error', $4, $5, now() - interval '10 minutes')`,
        [skill.id, ids[slipper], ex.mistaken, ex.mistake, k === 0 ? clear.rows[0].id : null],
      );
      explanations += 2;

      for (const [i, sid] of ids.entries()) {
        // Pre: strong students ace it, others miss most. Post: learners improve.
        const preTotal = Math.max(skill.pre, 1);
        const postTotal = Math.max(skill.post, 1);
        const preCorrect = strong(i, k) ? preTotal : Math.floor(preTotal / 3);
        const postCorrect = strong(i, k) ? postTotal : Math.max(postTotal - 1, Math.ceil(postTotal / 2));
        await client.query(
          `INSERT INTO quiz_attempts (student_id, skill_id, phase, correct, total, score, taken_at)
           VALUES ($1, $2, 'pre', $3, $4, $5, now() - interval '22 minutes'),
                  ($1, $2, 'post', $6, $7, $8, now() - interval '2 minutes')`,
          [sid, skill.id, preCorrect, preTotal, preCorrect / preTotal, postCorrect, postTotal, postCorrect / postTotal],
        );
        if (!strong(i, k) && k === 0 && i === slipper) {
          // An honest "Still confused" before it clicked (Humility: deal with reality).
          await client.query(
            "INSERT INTO explanation_feedback (explanation_id, student_id, helped, created_at) VALUES ($1, $2, false, now() - interval '13 minutes')",
            [clear.rows[0].id, sid],
          );
        }
        if (!strong(i, k)) {
          await client.query(
            "INSERT INTO views (explanation_id, student_id, opened_at) VALUES ($1, $2, now() - interval '12 minutes')",
            [clear.rows[0].id, sid],
          );
          await client.query(
            "INSERT INTO explanation_feedback (explanation_id, student_id, helped, created_at) VALUES ($1, $2, true, now() - interval '11 minutes')",
            [clear.rows[0].id, sid],
          );
        }
      }
    }

    await client.query("COMMIT");
    return { students: ids.length, explanations };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
