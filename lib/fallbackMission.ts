import type { MissionOutput } from "./mission";

// Hand-checked arc length unit (HomeRoom.md §9, §12). Mission is the big idea; the quiz keeps the
// coaster example. Used when Gemini is
// down or slow during the demo, so "Arc length" always produces a mission.
// Answers: L = ∫₀¹² √(1 + x/4) dx = 56/3 ≈ 18.67 → ≈ 186.7 m ≈ $93,300.

const SETUP = "Set up the integral";
const SQUARE = "Find and square f'(x)";
const EVALUATE = "Evaluate the integral";

export const ARC_LENGTH_FALLBACK: MissionOutput = {
  mission_title: "Measure the true length of a curve",
  who_it_helps:
    "Engineers, builders, designers and animators who work with curved paths and have to know how long they really are.",
  why_it_matters:
    "Roads, cables, roller coaster tracks and animation paths all curve. Their true length, not the straight-line distance, decides how much material to buy, what it costs and how long a trip takes.",
  why_it_matters_to_you:
    "Every route length in a map app and every character gliding smoothly along a curve in a game comes from adding up a curve this way.",
  three_alternatives: [
    {
      mission_title: "Find how far something really travels",
      who_it_helps: "Coaches, delivery planners and anyone tracking movement along a winding route.",
      why_it_matters:
        "A runner on a curved trail, a drone on a bending flight path and a bike on a hilly road all cover more ground than the straight line between start and finish.",
      why_it_matters_to_you:
        "Your running app and your phone's step counter estimate the distance you cover along curved paths.",
    },
    {
      mission_title: "Compare curved and straight-line distances",
      who_it_helps: "Planners and builders deciding between routes, cables and designs.",
      why_it_matters:
        "Knowing how much longer a curve is than a straight line tells you when a shortcut is worth it and how much extra material a curved design needs.",
      why_it_matters_to_you:
        "You make this trade-off yourself whenever you pick between a short steep path and a longer winding one.",
    },
    {
      mission_title: "Move at a steady speed along a curve",
      who_it_helps: "Animators, game developers and robotics engineers who move things along curved paths.",
      why_it_matters:
        "Stepping evenly in x makes an object rush through steep parts of a curve. Stepping by equal arc length keeps its speed the same everywhere.",
      why_it_matters_to_you:
        "Smooth camera moves in films and games, and robot arms that don't jerk, rely on this idea.",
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
