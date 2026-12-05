import type { MissionOutput } from "./mission";

// Hand-checked arc length unit (HomeRoom.md §9, §12). Used when Gemini is
// down or slow during the demo, so "Arc length" always produces a mission.
// Answers: L = ∫₀¹² √(1 + x/4) dx = 56/3 ≈ 18.67 → ≈ 186.7 m ≈ $93,300.

const SETUP = "Set up the integral";
const SQUARE = "Find and square f'(x)";
const EVALUATE = "Evaluate the integral";

export const ARC_LENGTH_FALLBACK: MissionOutput = {
  mission_title: "Build the coaster track",
  who_it_helps:
    "A theme park crew that has to order steel track before building a new hill.",
  why_it_matters:
    "The hill follows \\( y = \\tfrac{1}{3}x^{3/2} \\) from \\( x = 0 \\) to \\( x = 12 \\) (in tens of meters), and track costs $500 per meter. Getting the length right means ordering about 187 m, close to $93,300, instead of guessing.",
  three_alternatives: [
    {
      mission_title: "Price a mountain bike trail",
      who_it_helps: "A county parks department paving a curved trail with crushed gravel.",
      why_it_matters:
        "Gravel is priced per meter of trail, so the curve's true length sets the budget, not the straight-line distance on the map.",
    },
    {
      mission_title: "Cable a suspension footbridge",
      who_it_helps: "A town replacing the sagging cable on a pedestrian bridge over a creek.",
      why_it_matters:
        "The cable hangs in a curve; ordering by the span alone leaves it several meters short.",
    },
    {
      mission_title: "Mark a river kayak course",
      who_it_helps: "A youth kayak club setting buoys along a bending stretch of river.",
      why_it_matters:
        "Race distance has to be measured along the river's curve so times are fair from year to year.",
    },
  ],
  skills: [SETUP, SQUARE, EVALUATE],
  pre_quiz: [
    {
      prompt:
        "Which integral gives the length of the curve \\( y = f(x) \\) from \\( x = a \\) to \\( x = b \\)?",
      choices: [
        "\\( \\int_a^b \\sqrt{1 + [f'(x)]^2}\\,dx \\)",
        "\\( \\int_a^b \\sqrt{1 + f'(x)}\\,dx \\)",
        "\\( \\int_a^b \\left(1 + [f'(x)]^2\\right)dx \\)",
        "\\( \\int_a^b \\sqrt{1 + [f(x)]^2}\\,dx \\)",
      ],
      answer_index: 0,
      skill: SETUP,
    },
    {
      prompt:
        "The coaster hill is \\( y = \\tfrac{1}{3}x^{3/2} \\) from \\( x = 0 \\) to \\( x = 12 \\). What are the limits of the arc length integral?",
      choices: [
        "\\( 0 \\) to \\( \\tfrac{1}{3} \\)",
        "\\( 1 \\) to \\( 12 \\)",
        "\\( 0 \\) to \\( 12 \\)",
        "\\( 0 \\) to \\( 4 \\)",
      ],
      answer_index: 2,
      skill: SETUP,
    },
    {
      prompt: "If \\( f(x) = \\tfrac{1}{3}x^{3/2} \\), what is \\( f'(x) \\)?",
      choices: [
        "\\( x^{1/2} \\)",
        "\\( \\tfrac{1}{2}x^{1/2} \\)",
        "\\( \\tfrac{1}{3}x^{1/2} \\)",
        "\\( \\tfrac{1}{2}x^{3/2} \\)",
      ],
      answer_index: 1,
      skill: SQUARE,
    },
    {
      prompt: "If \\( f'(x) = \\tfrac{1}{2}\\sqrt{x} \\), what is \\( [f'(x)]^2 \\)?",
      choices: [
        "\\( \\tfrac{x}{2} \\)",
        "\\( \\tfrac{\\sqrt{x}}{4} \\)",
        "\\( \\tfrac{x^2}{4} \\)",
        "\\( \\tfrac{x}{4} \\)",
      ],
      answer_index: 3,
      skill: SQUARE,
    },
    {
      prompt: "Evaluate \\( \\int_0^{12} \\sqrt{1 + \\tfrac{x}{4}}\\,dx \\).",
      choices: [
        "\\( \\tfrac{14}{3} \\)",
        "\\( \\tfrac{56}{3} \\)",
        "\\( \\tfrac{28}{3} \\)",
        "\\( \\tfrac{112}{3} \\)",
      ],
      answer_index: 1,
      skill: EVALUATE,
    },
  ],
  post_quiz: [
    {
      prompt:
        "Which integral gives the length of \\( y = x^2 \\) from \\( x = 0 \\) to \\( x = 2 \\)?",
      choices: [
        "\\( \\int_0^2 \\sqrt{1 + 2x}\\,dx \\)",
        "\\( \\int_0^2 \\sqrt{1 + 4x^2}\\,dx \\)",
        "\\( \\int_0^2 \\sqrt{1 + x^4}\\,dx \\)",
        "\\( \\int_0^2 \\left(1 + 4x^2\\right)dx \\)",
      ],
      answer_index: 1,
      skill: SETUP,
    },
    {
      prompt:
        "Zoom in on a tiny piece of a curve. It moves \\( dx \\) across and \\( dy \\) up. About how long is that piece?",
      choices: [
        "\\( dx + dy \\)",
        "\\( dx \\cdot dy \\)",
        "\\( \\sqrt{dx + dy} \\)",
        "\\( \\sqrt{dx^2 + dy^2} \\)",
      ],
      answer_index: 3,
      skill: SETUP,
    },
    {
      prompt: "If \\( f(x) = \\tfrac{2}{3}x^{3/2} \\), what is \\( f'(x) \\)?",
      choices: [
        "\\( x^{1/2} \\)",
        "\\( \\tfrac{2}{3}x^{1/2} \\)",
        "\\( x^{3/2} \\)",
        "\\( \\tfrac{4}{15}x^{5/2} \\)",
      ],
      answer_index: 0,
      skill: SQUARE,
    },
    {
      prompt: "If \\( f'(x) = \\sqrt{x} \\), what is \\( 1 + [f'(x)]^2 \\)?",
      choices: [
        "\\( 1 + \\sqrt{x} \\)",
        "\\( 1 + x^2 \\)",
        "\\( 1 + x \\)",
        "\\( (1 + \\sqrt{x})^2 \\)",
      ],
      answer_index: 2,
      skill: SQUARE,
    },
    {
      prompt: "Evaluate \\( \\int_0^{3} \\sqrt{1 + x}\\,dx \\).",
      choices: [
        "\\( \\tfrac{7}{3} \\)",
        "\\( \\tfrac{16}{3} \\)",
        "\\( 2 \\)",
        "\\( \\tfrac{14}{3} \\)",
      ],
      answer_index: 3,
      skill: EVALUATE,
    },
  ],
};

/** True when a topic is close enough to the demo unit to use the fallback. */
export function matchesArcLength(topic: string): boolean {
  return /arc\s*-?\s*length/i.test(topic);
}
