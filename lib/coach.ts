import "server-only";
import { z } from "zod";
import { generateJson } from "./ai";

// Study coach: a voice chatbot on the Learn step. It does not replace classmates (PBM: Knowledge,
// Motivation). It gives a short hint, then points the student to the best classmate explanation,
// so the reading is logged as a view and that classmate can earn credit if the student improves.
// It never sees the quizzes or the answer key, so it can't leak quiz answers.

export const COACH_QUESTION_MAX = 500;
export const COACH_HISTORY_MAX = 6;
const EXCERPT_CHARS = 600;

export type CoachTurn = { role: "student" | "coach"; text: string };
export type CoachSource = { id: string; authorName: string; text: string };
export type CoachReply = { reply: string; spoken: string; explanationId: string | null };

const ReplySchema = z.object({
  reply: z.string().trim().min(1).max(700),
  spoken: z.string().trim().min(1).max(700),
  // "E1".."E3" for a classmate explanation, or "" for none.
  point_to: z.string().trim(),
});

const SYSTEM = `You are the study coach in HomeRoom, a classroom app where students learn from each other's explanations.
Your job is to get the student unstuck and send them to a classmate's explanation, not to replace it.
Rules:
- Reply in at most 3 short sentences, calm and plain, like a kind tutor. No emojis, no hype.
- Give a hint or a guiding question, not a full worked solution. Never give the final answer to a calculation.
- If a classmate explanation below helps with the question, name its author and set point_to to its label (E1, E2 or E3).
  Choose the one that best fits; prefer the earlier label when they fit equally (they are ranked by how much they helped).
- If none fits, set point_to to "" and suggest asking the teacher or posting the question.
- Stay on the skill and topic. If the question is off-topic, steer back in one sentence.
- In reply, write math as LaTeX inside \\( ... \\); never use $ for math.
- spoken is the same reply written to be read aloud: math in plain words, no LaTeX, no symbols.`;

export async function askCoach(input: {
  topic: string;
  skill: string;
  sources: CoachSource[];
  history: CoachTurn[];
  question: string;
}): Promise<CoachReply> {
  const sources = input.sources.slice(0, 3);
  const list = sources.length
    ? sources.map((s, i) => `E${i + 1} by ${s.authorName}:\n${s.text.slice(0, EXCERPT_CHARS)}`).join("\n\n")
    : "(No classmate has explained this skill yet.)";
  const history = input.history
    .slice(-COACH_HISTORY_MAX)
    .map((t) => `${t.role === "student" ? "Student" : "Coach"}: ${t.text}`)
    .join("\n");

  const prompt = `Topic: ${input.topic}
Skill: ${input.skill}

Classmate explanations, best first:
${list}

${history ? `Conversation so far:\n${history}\n\n` : ""}Student: ${input.question}

Return JSON with reply, spoken and point_to.`;

  const out = await generateJson(ReplySchema, prompt, { system: SYSTEM, temperature: 0.4, thinking: "low" });
  const match = /^E([1-3])$/i.exec(out.point_to);
  const source = match ? sources[Number(match[1]) - 1] : undefined;
  return { reply: out.reply, spoken: out.spoken, explanationId: source?.id ?? null };
}
