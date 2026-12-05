import "server-only";
import { connection } from "next/server";
import type { PoolClient } from "pg";
import { getPool } from "./db";
import { generateJoinCode } from "./joinCode";
import { isRealText, type MissionIdea, type MissionOutput, type QuizQuestion } from "./mission";

// Saving and loading units (step 1). Shapes here are what the API returns.

export type Mission = {
  title: string;
  whoItHelps: string;
  whyItMatters: string;
  /** Added later; units created before it have none. */
  whyItMattersToYou?: string;
};
export type Skill = { id: string; name: string };
export type Question = {
  id: string;
  skillId: string;
  prompt: string;
  choices: string[];
  answerIndex: number;
};
export type MissionSource = "groq" | "gemini" | "fallback";

export type UnitDetail = {
  unitId: string;
  joinCode: string;
  teacherName: string;
  topic: string;
  grade: string;
  mission: Mission;
  alternatives: Mission[];
  /** A Mentor's pick from alternatives, if any. */
  nextMission: { index: number; mission: Mission; pickedBy: string | null; tx: string | null } | null;
  skills: Skill[];
  preQuiz: Question[];
  postQuiz: Question[];
};

// Stored in units.mission (JSONB).
type StoredMission = Mission & { alternatives: Mission[]; source: MissionSource };

const toMission = (m: MissionIdea): Mission => ({
  title: m.mission_title,
  whoItHelps: m.who_it_helps,
  whyItMatters: m.why_it_matters,
  whyItMattersToYou: isRealText(m.student_connection, 20) ? m.student_connection.trim() : undefined,
});

const JOIN_CODE_ATTEMPTS = 8;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function insertUnitRow(
  client: PoolClient,
  input: { teacherName: string; topic: string; grade: string },
  mission: StoredMission,
): Promise<{ id: string; joinCode: string }> {
  for (let i = 0; i < JOIN_CODE_ATTEMPTS; i++) {
    const joinCode = generateJoinCode();
    // ON CONFLICT DO NOTHING: a taken code returns no row, so try another.
    const { rows } = await client.query<{ id: string }>(
      `INSERT INTO units (teacher_name, topic, grade, mission, join_code)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (join_code) DO NOTHING
       RETURNING id`,
      [input.teacherName, input.topic, input.grade, JSON.stringify(mission), joinCode],
    );
    if (rows[0]) return { id: rows[0].id, joinCode };
  }
  throw new Error("Could not find a free join code.");
}

async function insertQuiz(
  client: PoolClient,
  unitId: string,
  phase: "pre" | "post",
  quiz: QuizQuestion[],
  skillIdByName: Map<string, string>,
): Promise<Question[]> {
  const out: Question[] = [];
  for (const [position, q] of quiz.entries()) {
    const skillId = skillIdByName.get(q.skill.trim().toLowerCase());
    if (!skillId) throw new Error(`Unknown skill "${q.skill}"`); // schema already guards this
    const { rows } = await client.query<{ id: string }>(
      `INSERT INTO questions (unit_id, skill_id, phase, position, prompt, choices, answer_index)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id`,
      [unitId, skillId, phase, position, q.prompt, JSON.stringify(q.choices), q.answer_index],
    );
    out.push({
      id: rows[0].id,
      skillId,
      prompt: q.prompt,
      choices: q.choices,
      answerIndex: q.answer_index,
    });
  }
  return out;
}

/** Saves a unit, its 3 skills and 10 questions in one transaction. */
export async function createUnit(
  input: { teacherName: string; topic: string; grade: string },
  generated: MissionOutput,
  source: MissionSource,
): Promise<UnitDetail> {
  const mission = toMission(generated);
  const alternatives = generated.three_alternatives.map(toMission);

  const client = await getPool().connect();
  try {
    await client.query("BEGIN");

    const unit = await insertUnitRow(client, input, { ...mission, alternatives, source });

    const skills: Skill[] = [];
    const skillIdByName = new Map<string, string>();
    for (const [position, name] of generated.skills.entries()) {
      const { rows } = await client.query<{ id: string }>(
        `INSERT INTO skills (unit_id, name, position) VALUES ($1, $2, $3) RETURNING id`,
        [unit.id, name.trim(), position],
      );
      skills.push({ id: rows[0].id, name: name.trim() });
      skillIdByName.set(name.trim().toLowerCase(), rows[0].id);
    }

    const preQuiz = await insertQuiz(client, unit.id, "pre", generated.pre_quiz, skillIdByName);
    const postQuiz = await insertQuiz(client, unit.id, "post", generated.post_quiz, skillIdByName);

    await client.query("COMMIT");

    return {
      unitId: unit.id,
      joinCode: unit.joinCode,
      teacherName: input.teacherName,
      topic: input.topic,
      grade: input.grade,
      mission,
      alternatives,
      nextMission: null,
      skills,
      preQuiz,
      postQuiz,
    };
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/** Loads a unit with its mission, skills and both quizzes. Null if not found. */
export async function getUnit(unitId: string): Promise<UnitDetail | null> {
  if (!UUID.test(unitId)) return null;
  await connection(); // live data: never prerender
  const pool = getPool();
  const { rows: units } = await pool.query<{
    id: string;
    join_code: string;
    teacher_name: string;
    topic: string;
    grade: string;
    mission: StoredMission | null;
    next_mission: { index: number; mission: Mission } | null;
    picked_by: string | null;
    next_mission_tx: string | null;
  }>(
    `SELECT u.id, u.join_code, u.teacher_name, u.topic, u.grade, u.mission, u.next_mission, u.next_mission_tx,
            s.display_name AS picked_by
       FROM units u LEFT JOIN students s ON s.id = u.next_mission_by
      WHERE u.id = $1`,
    [unitId],
  );
  const u = units[0];
  if (!u) return null;

  const [{ rows: skills }, { rows: questions }] = await Promise.all([
    pool.query<{ id: string; name: string }>(
      `SELECT id, name FROM skills WHERE unit_id = $1 ORDER BY position`,
      [unitId],
    ),
    pool.query<{
      id: string;
      skill_id: string;
      phase: "pre" | "post";
      prompt: string;
      choices: string[];
      answer_index: number;
    }>(
      `SELECT id, skill_id, phase, prompt, choices, answer_index
       FROM questions WHERE unit_id = $1 ORDER BY phase, position`,
      [unitId],
    ),
  ]);

  const toQuestion = (q: (typeof questions)[number]): Question => ({
    id: q.id,
    skillId: q.skill_id,
    prompt: q.prompt,
    choices: q.choices,
    answerIndex: q.answer_index,
  });

  const stored = u.mission;
  return {
    unitId: u.id,
    joinCode: u.join_code,
    teacherName: u.teacher_name,
    topic: u.topic,
    grade: u.grade,
    mission: stored
      ? {
          title: stored.title,
          whoItHelps: stored.whoItHelps,
          whyItMatters: stored.whyItMatters,
          whyItMattersToYou: stored.whyItMattersToYou,
        }
      : { title: u.topic, whoItHelps: "", whyItMatters: "" },
    alternatives: stored?.alternatives ?? [],
    nextMission: u.next_mission ? { ...u.next_mission, pickedBy: u.picked_by, tx: u.next_mission_tx } : null,
    skills,
    preQuiz: questions.filter((q) => q.phase === "pre").map(toQuestion),
    postQuiz: questions.filter((q) => q.phase === "post").map(toQuestion),
  };
}
