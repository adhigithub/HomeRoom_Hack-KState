import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import { generateJson } from "./ai";
import { query } from "./db";
import { getResults, type Results } from "./results";

// AI summary of the Results page, for the teacher. Written from the same numbers the page shows,
// never invented ones. Stored in units.results_summary with a key of the numbers it was written
// from: the page refreshes live, so the AI runs again only when the results change, and at most
// once a minute (Groq's free tier allows about 8000 tokens a minute).

const MIN_REGEN_MS = 60_000;

const SummarySchema = z.object({
  headline: z.string().trim().min(10).max(220),
  went_well: z.string().trim().min(10).max(400),
  needs_attention: z.string().trim().min(10).max(400),
  pbm: z.string().trim().min(10).max(400),
  next_step: z.string().trim().min(10).max(300),
});

export type ResultsSummary = z.infer<typeof SummarySchema>;

export type SummaryResponse =
  | { status: "empty" }
  | { status: "ready"; summary: ResultsSummary; key: string; generatedAt: string; upToDate: boolean; retryInMs?: number }
  | { status: "error"; error: string };

const SYSTEM = `You write short, plain-language summaries of class results for a teacher using HomeRoom,
a peer-learning app built on Koch's Principle Based Management (PBM).
Use only the numbers given. Never invent numbers, names or events. No emojis, no hype, no praise words like "amazing".
Write like a calm colleague: specific, short sentences, use students' names. Students marked (AI) are simulated classmates.
Write any math as LaTeX inside \\( ... \\); never use $ for math.`;

// Only the facts the summary is written from; their hash decides when to write a new one.
function facts(r: Results) {
  return {
    topic: r.topic,
    pbmOn: r.pbmOn,
    totals: r.totals,
    skills: r.skills.map((s) => ({
      name: s.name,
      before: s.prePct,
      after: s.postPct,
      explaining: s.explaining,
      learning: s.learning,
      mostHelpful: s.best
        ? { author: s.best.author + (s.best.isTeacher ? " (teacher)" : ""), readers: s.best.readers, beatAverageBy: s.best.extra }
        : null,
    })),
    students: r.students.map((s) => ({
      name: s.name + (s.isAI ? " (AI)" : ""),
      before: s.prePct,
      after: s.postPct,
      change: s.changePts,
      taught: s.explained,
      learned: s.learned,
      credit: s.credit,
      helpedClassmates: s.helped,
      level: s.level,
      alert: s.alert,
    })),
  };
}

export function summaryKey(r: Results): string {
  return createHash("sha256").update(JSON.stringify(facts(r))).digest("hex").slice(0, 16);
}

function prompt(r: Results): string {
  return `Summarize these results for the teacher. Percentages are quiz scores; "change" is points gained from pre-quiz to post-quiz.
Credit is earned only when a classmate who read a student's explanation improved more than the class average.
Levels: learner, explainer, mentor (mentors pick the next mission).

${JSON.stringify(facts(r))}

Return JSON with:
- headline: one sentence on how the class did overall, with the before and after class score.
- went_well: 1 or 2 sentences on the strongest gains and which explanations helped most (name them).
- needs_attention: 1 or 2 sentences naming students or skills that need help (alerts, drops, low post scores, unfinished quizzes). If none, say so plainly.
- pbm: 1 or 2 sentences on PBM in action: who created value for classmates (credit, helped classmates, mentors), errors caught, challenges.
- next_step: one concrete thing the teacher could do next class, based on the weakest skill or students.`;
}

type Row = { results_summary: ResultsSummary | null; results_summary_key: string | null; results_summary_at: Date | null };

// One generation per unit at a time, even if several tabs ask together.
const inFlight = new Map<string, Promise<SummaryResponse>>();

export async function getResultsSummary(unitId: string, force = false): Promise<SummaryResponse | null> {
  const r = await getResults(unitId);
  if (!r) return null;
  if (r.totals.finished === 0) return { status: "empty" };

  const key = summaryKey(r);
  const [row] = await query<Row>(
    "SELECT results_summary, results_summary_key, results_summary_at FROM units WHERE id = $1",
    [unitId],
  );
  const stored = row?.results_summary && row.results_summary_at
    ? { summary: row.results_summary, key: row.results_summary_key ?? "", at: row.results_summary_at }
    : null;

  if (stored && stored.key === key && !force) {
    return { status: "ready", summary: stored.summary, key, generatedAt: stored.at.toISOString(), upToDate: true };
  }
  // Results changed (or a refresh was asked for) but the last summary is very recent: keep it for now.
  const age = stored ? Date.now() - stored.at.getTime() : Infinity;
  if (stored && age < MIN_REGEN_MS) {
    return {
      status: "ready",
      summary: stored.summary,
      key: stored.key,
      generatedAt: stored.at.toISOString(),
      upToDate: stored.key === key,
      retryInMs: MIN_REGEN_MS - age,
    };
  }

  const running = inFlight.get(unitId);
  if (running) return running;
  const job = (async (): Promise<SummaryResponse> => {
    try {
      const summary = await generateJson(SummarySchema, prompt(r), { system: SYSTEM, temperature: 0.3, thinking: "low" });
      const [saved] = await query<{ at: Date }>(
        `UPDATE units SET results_summary = $2::jsonb, results_summary_key = $3, results_summary_at = now()
          WHERE id = $1 RETURNING results_summary_at AS at`,
        [unitId, JSON.stringify(summary), key],
      );
      return { status: "ready", summary, key, generatedAt: (saved?.at ?? new Date()).toISOString(), upToDate: true };
    } catch (err) {
      console.warn("[results-summary]", err instanceof Error ? err.message : err);
      if (stored) {
        return { status: "ready", summary: stored.summary, key: stored.key, generatedAt: stored.at.toISOString(), upToDate: false };
      }
      return { status: "error", error: "Couldn't write the summary right now. Try again in a minute." };
    } finally {
      inFlight.delete(unitId);
    }
  })();
  inFlight.set(unitId, job);
  return job;
}
