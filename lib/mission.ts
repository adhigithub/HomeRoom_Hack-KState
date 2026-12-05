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

const MissionIdeaSchema = z.object({
  mission_title: z.string().min(1),
  who_it_helps: z.string().min(1),
  why_it_matters: z.string().min(1),
  why_it_matters_to_you: z.string().min(1),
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
});

export type MissionOutput = z.infer<typeof MissionOutputSchema>;
export type MissionIdea = z.infer<typeof MissionIdeaSchema>;
export type QuizQuestion = z.infer<typeof QuestionSchema>;

const SYSTEM = `You write classroom units for HomeRoom, a peer-learning app.
Write in plain, calm, teacher-like language. No emojis, no hype words.
Write all math as LaTeX inside \\( ... \\), for example \\( \\int_0^{12} \\sqrt{1 + x/4}\\,dx \\).
Never use $ as a math delimiter; $ is only for money.`;

function missionPrompt(topic: string, grade: string): string {
  return `Turn this school topic into a real-world mission for ${grade} students.
Topic: ${topic}

Set every mission in the present day, in a world these students recognize or could work in soon:
tech they use (apps, games, phones, maps, streaming), climate and energy (EVs, solar, batteries),
sports, health, creators, delivery and transport, or their own school and town.
Avoid dated textbook settings (trains leaving stations, fencing a farmer's field, ladders against walls).

Return JSON with:
- mission_title: short and concrete, an action (e.g. "Price the track for a new coaster").
- who_it_helps: one sentence naming the real people today who benefit.
- why_it_matters: one or two sentences with realistic present-day numbers (cost, time, range, safety
  or fairness) and what goes wrong if the math is off.
- why_it_matters_to_you: one sentence addressed to the student as "you": where this exact skill shows
  up in their life now or in a job they could have. Specific and true, no hype.
- three_alternatives: 3 other present-day missions for the same topic, each with mission_title,
  who_it_helps, why_it_matters and why_it_matters_to_you.
- skills: exactly 3 short skill names (3 to 6 words each) a student needs for this mission, in the order they are used.
- pre_quiz and post_quiz: exactly 5 multiple-choice questions each.
  Each question has prompt, choices (exactly 4), answer_index (0-3) and skill (copied exactly from skills).
  Every skill must appear in both quizzes. The two quizzes test the same skills at the same difficulty
  but use different numbers and wording. Exactly one choice is correct; check your math.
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
