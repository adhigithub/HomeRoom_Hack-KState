import "server-only";
import { z } from "zod";
import { ThinkingLevel } from "@google/genai";
import { generateJson } from "./gemini";

// What Gemini must return for a new unit (HomeRoom.md §4 step 1, §9).
// Math is written as LaTeX inside \( ... \) so "$" stays free for money.

export const QUIZ_LENGTH = 5;
export const SKILL_COUNT = 3;

const QuestionSchema = z.object({
  prompt: z.string().min(1),
  choices: z.array(z.string().min(1)).length(4),
  answer_index: z.number().int().min(0).max(3),
  skill: z.string().min(1),
});

// Real text, not a stray ": " or "N/A". A failed check makes generateJson retry.
const sentence = (min: number) =>
  z
    .string()
    .trim()
    .min(min)
    .refine((t) => /[a-z]{3,}/i.test(t) && !/^(n\/?a|none|tbd)$/i.test(t), "must be real text");

const MissionIdeaSchema = z.object({
  mission_title: sentence(8),
  who_it_helps: sentence(20),
  why_it_matters: sentence(30),
  why_it_matters_to_you: sentence(30),
});

export const MissionOutputSchema = MissionIdeaSchema.extend({
  three_alternatives: z.array(MissionIdeaSchema).length(3),
  skills: z.array(z.string().min(1)).length(SKILL_COUNT),
  pre_quiz: z.array(QuestionSchema).length(QUIZ_LENGTH),
  post_quiz: z.array(QuestionSchema).length(QUIZ_LENGTH),
}).superRefine((m, ctx) => {
  const skills = m.skills.map((s) => s.trim().toLowerCase());
  if (new Set(skills).size !== skills.length) {
    ctx.addIssue({ code: "custom", message: "skills must be 3 different names" });
  }
  // The credit engine compares pre vs post per skill, so every question must
  // name one of the 3 skills exactly, and both quizzes must cover all 3.
  for (const phase of ["pre_quiz", "post_quiz"] as const) {
    const covered = new Set<string>();
    m[phase].forEach((q, i) => {
      const k = q.skill.trim().toLowerCase();
      if (!skills.includes(k)) {
        ctx.addIssue({
          code: "custom",
          path: [phase, i, "skill"],
          message: `skill "${q.skill}" is not one of the 3 skills`,
        });
      }
      covered.add(k);
    });
    for (const s of skills) {
      if (!covered.has(s)) {
        ctx.addIssue({ code: "custom", path: [phase], message: `no question tests "${s}"` });
      }
    }
  }
  // Same number of questions per skill in both quizzes, so pre vs post gains are fair.
  const count = (quiz: typeof m.pre_quiz, s: string) =>
    quiz.filter((q) => q.skill.trim().toLowerCase() === s).length;
  for (const s of skills) {
    if (count(m.pre_quiz, s) !== count(m.post_quiz, s)) {
      ctx.addIssue({
        code: "custom",
        path: ["post_quiz"],
        message: `"${s}" has ${count(m.pre_quiz, s)} pre-quiz questions but ${count(m.post_quiz, s)} post-quiz questions; use the same number`,
      });
    }
  }
});

export type MissionOutput = z.infer<typeof MissionOutputSchema>;
export type MissionIdea = z.infer<typeof MissionIdeaSchema>;
export type QuizQuestion = z.infer<typeof QuestionSchema>;

const SYSTEM = `You write classroom units for HomeRoom, a peer-learning app.
Write in plain, calm, teacher-like language. No emojis, no hype words.
Write all math as LaTeX inside \\( ... \\), for example \\( \\int_0^{12} \\sqrt{1 + x/4}\\,dx \\).
Never use $ as a math delimiter; $ is only for money.`;

function missionPrompt(topic: string, grade: string): string {
  return `Turn this school topic into a mission for ${grade} students.
Topic: ${topic}

The mission is to learn this topic and use it to help real people today. Students complete it by
mastering the 3 skills below, so the mission must need exactly what the topic teaches.
Do not turn it into building an app, game, website or product unless the topic itself is about building one.

Connect the topic to the present day through what it explains or lets you do now:
- Math and science: a real calculation or decision people make today, with realistic numbers.
- History and social studies: use the past to understand or act on a present-day question
  (a civic decision, a debate, a local issue, a pattern that repeats today).
- English and languages: communicate something that matters to a real audience.
- Other subjects: the real situation today where this knowledge changes what someone does.
Avoid dated textbook settings (trains leaving stations, fencing a farmer's field, ladders against walls).

Examples of the right shape:
- Arc length: "Price the track for a new coaster" (ride engineers must order the right length of steel).
- The American Revolution: "Brief the town council on taxation without representation" (residents
  debating a new local fee, using how colonists argued and organized against the Stamp Act).

Return JSON with:
- mission_title: short and concrete, an action students take (not a product they build).
- who_it_helps: one sentence naming the real people today who benefit from the student understanding this.
- why_it_matters: one or two sentences on the real stakes today, with specifics (numbers, dates, places
  or consequences), and what goes wrong without this understanding.
- why_it_matters_to_you: one sentence addressed to the student as "you": where this understanding shows
  up in their own life now (as a citizen, voter, consumer, reader, team member) or in a job they could have.
  Specific and true, no hype.
- three_alternatives: 3 other present-day missions for the same topic, same rules, each with mission_title,
  who_it_helps, why_it_matters and why_it_matters_to_you.
- skills: exactly 3 short skill names (3 to 6 words each) a student needs for this mission, in the order they are used.
- pre_quiz and post_quiz: exactly 5 multiple-choice questions each.
  Each question has prompt, choices (exactly 4), answer_index (0-3) and skill (copied exactly from skills).
  Every skill must appear in both quizzes, with the same number of questions per skill in each
  (for example 2, 2 and 1). The two quizzes test the same skills at the same difficulty
  but use different numbers, examples and wording. Exactly one choice is correct; check every answer.
  Vary which position holds the correct answer.`;
}

export async function generateMission(topic: string, grade: string): Promise<MissionOutput> {
  return generateJson(MissionOutputSchema, missionPrompt(topic, grade), {
    system: SYSTEM,
    temperature: 0.6,
    // LOW keeps the teacher's wait short while still checking quiz math.
    thinking: ThinkingLevel.LOW,
  });
}
