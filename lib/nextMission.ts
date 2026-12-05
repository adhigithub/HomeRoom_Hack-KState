import "server-only";
import { query } from "./db";
import type { Mission } from "./units";
import { explorerTxUrl, recordMentorCertificate } from "./solana";

// Mentor picks the next mission (HomeRoom.md §5.3, demo step 5). Decision rights are earned:
// only a student who reached Mentor (credit engine, lib/credit.ts) can choose, from the
// 3 alternatives the AI wrote with the unit. Any Mentor may change the pick; the latest wins.

export type NextMissionPick = {
  index: number;
  mission: Mission;
  pickedBy: string | null;
  pickedAt: string;
  /** Solana devnet Explorer link for the Mentor certificate, when one was written. */
  certificateUrl: string | null;
};

export type MentorState = {
  unitId: string;
  isMentor: boolean;
  alternatives: Mission[];
  pick: NextMissionPick | null;
};

type Row = {
  id: string;
  alternatives: Mission[] | null;
  next_mission: { index: number; mission: Mission } | null;
  next_mission_at: Date | null;
  next_mission_tx: string | null;
  picked_by: string | null;
};

const UNIT_SQL = `
  SELECT u.id, u.mission->'alternatives' AS alternatives, u.next_mission, u.next_mission_at, u.next_mission_tx,
         s.display_name AS picked_by
    FROM units u LEFT JOIN students s ON s.id = u.next_mission_by
   WHERE u.id = $1`;

const toPick = (r: Row): NextMissionPick | null =>
  r.next_mission
    ? {
        index: r.next_mission.index,
        mission: r.next_mission.mission,
        pickedBy: r.picked_by,
        pickedAt: (r.next_mission_at ?? new Date()).toISOString(),
        certificateUrl: r.next_mission_tx ? explorerTxUrl(r.next_mission_tx) : null,
      }
    : null;

export async function getNextMissionPick(unitId: string): Promise<NextMissionPick | null> {
  const [r] = await query<Row>(UNIT_SQL, [unitId]);
  return r ? toPick(r) : null;
}

export async function isMentor(studentId: string, unitId: string): Promise<boolean> {
  const [r] = await query<{ ok: boolean }>(
    `SELECT EXISTS (SELECT 1 FROM levels l JOIN skills k ON k.id = l.skill_id
                     WHERE l.student_id = $1 AND k.unit_id = $2 AND l.level = 'mentor') AS ok`,
    [studentId, unitId],
  );
  return Boolean(r?.ok);
}

export async function getMentorState(studentId: string): Promise<MentorState | null> {
  const [s] = await query<{ unit_id: string }>("SELECT unit_id FROM students WHERE id = $1", [studentId]);
  if (!s) return null;
  const [r] = await query<Row>(UNIT_SQL, [s.unit_id]);
  if (!r) return null;
  return {
    unitId: s.unit_id,
    isMentor: await isMentor(studentId, s.unit_id),
    alternatives: r.alternatives ?? [],
    pick: toPick(r),
  };
}

export class PickError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export async function pickNextMission(studentId: string, index: number): Promise<NextMissionPick> {
  const state = await getMentorState(studentId);
  if (!state) throw new PickError("Join your class first.", 404);
  if (!state.isMentor) throw new PickError("Only a Mentor can pick the next mission.", 403);
  const mission = state.alternatives[index];
  if (!mission) throw new PickError("Pick one of the missions shown.", 400);

  await query(
    `UPDATE units SET next_mission = $2::jsonb, next_mission_by = $3, next_mission_at = now(), next_mission_tx = NULL
      WHERE id = $1`,
    [state.unitId, JSON.stringify({ index, mission }), studentId],
  );

  // Mentor certificate on Solana devnet (lib/solana.ts). Never blocks the pick: null on failure.
  const tx = await recordMentorCertificate({ unitId: state.unitId, studentId, missionTitle: mission.title });
  if (tx) {
    // Only if this pick is still the latest one.
    await query(
      `UPDATE units SET next_mission_tx = $3 WHERE id = $1 AND next_mission_by = $2 AND next_mission->>'index' = $4`,
      [state.unitId, studentId, tx, String(index)],
    );
  }
  const pick = await getNextMissionPick(state.unitId);
  return pick!;
}
