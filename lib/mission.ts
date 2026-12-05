import "server-only";
import { z } from "zod";
import { aiProvider, generateJson } from "./ai";

// What the AI must return for a new unit (HomeRoom.md §4 step 1, §9).
// Math is written as LaTeX inside \( ... \) so "$" stays free for money.

export const QUIZ_LENGTH = 5;
export const SKILL_COUNT = 3;

// "All of the above", "Both 1 and 3" etc. make the one-right-answer key ambiguous.
const COMBO_CHOICE = /\b(all|none) of the (above|these)\b|^both\b|^neither\b/i;
const sameChoice = (c: string) => c.replace(/\s+/g, "").toLowerCase();

const QuestionSchema = z
  .object({
    prompt: z.string().min(1),
    choices: z.array(z.string().min(1)).length(4),
    answer_index: z.number().int().min(0).max(3),
    skill: z.string().min(1),
  })
  .refine((q) => !q.choices.some((c) => COMBO_CHOICE.test(c.trim())), {
    message: 'no "all/none of the above" or "both ..." choices; write 4 separate answers',
    path: ["choices"],
  })
  .refine((q) => new Set(q.choices.map(sameChoice)).size === q.choices.length, {
    message: "the 4 choices must all be different",
    path: ["choices"],
  });

// Real text, not a stray ": " or "N/A".
export const isRealText = (t: string | undefined, min = 1): t is string =>
  typeof t === "string" &&
  t.trim().length >= min &&
  /[a-z]{3,}/i.test(t) &&
  !/^(n\/?a|none|tbd)$/i.test(t.trim());

// Required fields: a failed check makes generateJson retry.
const sentence = (min: number) =>
  z
    .string()
    .trim()
    .min(min)
    .refine((t) => isRealText(t), "must be real text");

const MissionIdeaSchema = z.object({
  mission_title: sentence(8),
  who_it_helps: sentence(20),
  why_it_matters: sentence(30),
  // Nice to have, so never a reason to fail the unit: junk is dropped in lib/units.ts.
  student_connection: z.string(),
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

export const SYSTEM = `You write classroom units for HomeRoom, a peer-learning app.
Write in plain, calm, teacher-like language. No emojis, no hype words.
Write all math as LaTeX inside \\( ... \\), for example \\( \\int_0^{12} \\sqrt{1 + x/4}\\,dx \\).
Never use $ as a math delimiter; $ is only for money.`;

export function missionPrompt(topic: string, grade: string): string {
  return `Turn this school topic into a mission for ${grade} students.
Topic: ${topic}

The mission is the big idea of the topic, stated as a goal students reach by mastering the 3 skills below.
Keep it at the level of the idea, not one narrow job or scenario: name what the topic lets people
understand or do, then show why that matters today with a few everyday examples.
Do not turn it into building an app, game, website or product unless the topic itself is about building one.

Connect the idea to the present day in a way that fits the subject:
- Math and science: what this lets people measure, predict or decide today.
- History and social studies: what the past explains about how people and power work today.
- English and languages: what this lets you understand or say better today.
Avoid dated textbook settings (trains leaving stations, fencing a farmer's field, ladders against walls).

Examples of the right level:
- Arc length: "Measure the true length of a curve". Why it matters: roads, cables, coaster tracks and
  animation paths all curve, and their real length decides cost, materials and timing.
- The American Revolution: "Understand how ordinary people changed their government". Why it matters:
  debates about taxes, representation and protest still shape elections and laws today.
- Photosynthesis: "Trace how plants turn light into food". Why it matters: it feeds almost every food
  chain, sets crop yields and pulls carbon dioxide out of the air.

Return JSON with:
- mission_title: 4 to 9 words in sentence case (only the first word and names capitalized), the big idea as
  a goal, starting with a verb. Not a single job, place or product.
- who_it_helps: one sentence naming the kinds of people today who rely on this understanding (broad groups,
  not one organization).
- why_it_matters: one or two sentences on why this idea matters today, with 2 or 3 varied everyday examples.
  Concrete, but not one detailed scenario.
- student_connection: one sentence addressed to the student as "you": where this shows up in their own
  life now (as a citizen, consumer, reader, player, team member) or later. True and specific, no hype.
- three_alternatives: 3 other missions for the same topic at the same level, each a different angle on
  the idea, with mission_title, who_it_helps, why_it_matters and student_connection.
- skills: exactly 3 short skill names (3 to 6 words each) a student needs for this mission, in the order they are used.
- pre_quiz and post_quiz: exactly 5 multiple-choice questions each.
  Each question has prompt, choices (exactly 4), answer_index (0-3) and skill (copied exactly from skills).
  Every skill must appear in both quizzes, with the same number of questions per skill in each
  (for example 2, 2 and 1). The two quizzes test the same skills at the same difficulty
  but use different numbers, examples and wording. Vary which position holds the correct answer.
  Answer key rules (check each question before you finish):
  - Exactly one choice is correct. Work the problem yourself and confirm answer_index points to it.
  - No two choices may be equivalent (for example \\( 9 \\times 7 \\) and \\( 7 \\times 9 \\) are both right).
  - No "all of the above", "none of the above", "both" or "neither" choices.
  - Wrap every math expression in \\( ... \\), in prompts and in every choice, even a short one like \\( 4 \\times 6 \\).`;
}

/** A mission chosen ahead of time (a Mentor's pick for the next unit). */
export type FixedMission = { title: string; whoItHelps: string; whyItMatters: string; whyItMattersToYou?: string };

function fixedMissionNote(m: FixedMission): string {
  return `

This unit continues the class's previous one. A student Mentor already chose its mission, so use it exactly:
- mission_title: ${m.title}
- who_it_helps: ${m.whoItHelps}
- why_it_matters: ${m.whyItMatters}
Write the 3 skills and both quizzes for this mission. The 3 alternatives should be new angles, not this one.`;
}

export async function generateMission(topic: string, grade: string, fixed?: FixedMission): Promise<MissionOutput> {
  const out = await generateJson(MissionOutputSchema, missionPrompt(topic, grade) + (fixed ? fixedMissionNote(fixed) : ""), {
    system: SYSTEM,
    temperature: 0.6,
    // Gemini: LOW keeps the teacher's wait short while still checking quiz math.
    // Groq (gpt-oss-120b) got quiz answers wrong at low; medium checked out (~11 s).
    thinking: aiProvider() === "groq" ? "medium" : "low",
  });
  if (!fixed) return out;
  // Keep the Mentor's mission word for word.
  return {
    ...out,
    mission_title: fixed.title,
    who_it_helps: fixed.whoItHelps,
    why_it_matters: fixed.whyItMatters,
    student_connection: fixed.whyItMattersToYou ?? out.student_connection,
  };
}
