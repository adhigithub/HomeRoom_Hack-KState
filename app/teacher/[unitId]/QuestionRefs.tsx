"use client";

// Q-number chips beside a skill. A tap opens the folded "Quiz questions" section,
// then the link scrolls to that question card.

export function QuestionRefs({ label, phase, numbers }: { label: string; phase: "pre" | "post"; numbers: number[] }) {
  if (numbers.length === 0) return null;
  return (
    <span className="inline-flex items-center gap-1">
      {label}
      {numbers.map((n) => (
        <a
          key={n}
          href={`#${phase}-q${n}`}
          onClick={() => {
            const box = document.getElementById("quiz-questions");
            if (box instanceof HTMLDetailsElement) box.open = true;
          }}
          className="rounded-sm border border-rule px-1.5 font-mono text-[12px] text-ink hover:border-ink-soft"
        >
          Q{n}
        </a>
      ))}
    </span>
  );
}
