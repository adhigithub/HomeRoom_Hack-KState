import type { MissionOutput } from "./mission";

// Hand-checked arc length unit (HomeRoom.md §9, §12), set in the present day. Used when Gemini is
// down or slow during the demo, so "Arc length" always produces a mission.
// Answers: L = ∫₀¹² √(1 + x/4) dx = 56/3 ≈ 18.67 → ≈ 186.7 m ≈ $93,300.

const SETUP = "Set up the integral";
const SQUARE = "Find and square f'(x)";
const EVALUATE = "Evaluate the integral";

export const ARC_LENGTH_FALLBACK: MissionOutput = {
  mission_title: "Price the track for a new coaster",
  who_it_helps:
    "A theme park's ride engineers, who have to order the steel track before construction can start.",
  why_it_matters:
    "The hill follows \\( y = \\tfrac{1}{3}x^{3/2} \\) from \\( x = 0 \\) to \\( x = 12 \\) (in tens of meters), and track costs $500 per meter. The curve is about 187 m long, close to $93,300. Order by the 120 m straight-line distance and the build stops about 67 m short, roughly $33,000 of missing track.",
  why_it_matters_to_you:
    "Game engines use this same calculation to move a character or camera along a curved path at a steady speed, and ride, road and drone-route designers run it every day.",
  three_alternatives: [
    {
      mission_title: "Plan an e-bike delivery route",
      who_it_helps: "A local food delivery co-op whose riders use e-bikes with limited battery range.",
      why_it_matters:
        "Battery range is measured along the actual road. A winding hill route is longer than the straight line on the map, and a rider who plans by the map can run out of charge mid-delivery.",
      why_it_matters_to_you:
        "Every map app that tells you how far a ride or run is adds up a curved route this way.",
    },
    {
      mission_title: "Run fiber internet to a rural school",
      who_it_helps: "Students and teachers at a rural school still waiting on fast, reliable internet.",
      why_it_matters:
        "The cable follows the hills, not a straight line. Order by the straight-line distance and the crew runs out of cable before reaching the school, and the install waits on a second order.",
      why_it_matters_to_you:
        "The video calls, games and streams you use every day run over cable someone had to measure along a curve.",
    },
    {
      mission_title: "Keep a game character's speed steady",
      who_it_helps: "Players of an indie platformer where the character speeds up and slows down on curved ramps.",
      why_it_matters:
        "Moving the character by equal steps in \\( x \\) makes it rush along steep parts of a ramp. Stepping by equal arc length keeps its speed the same everywhere, so the game feels fair.",
      why_it_matters_to_you:
        "If you ever build a game, this is how objects move smoothly along curved paths.",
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
