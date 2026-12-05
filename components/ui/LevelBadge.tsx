// Level badge (§15.6): small caps in a bordered box. MENTOR is the only pencil one.

export type Level = "learner" | "explainer" | "mentor";

const STYLE: Record<Level, string> = {
  learner: "border-rule text-ink-soft",
  explainer: "border-ink text-ink",
  mentor: "border-pencil bg-pencil/15 text-[#7a5408]",
};

export function LevelBadge({ level }: { level: Level }) {
  return (
    <span
      className={`inline-block rounded-sm border px-1.5 py-px text-[11px] font-medium uppercase tracking-[0.08em] ${STYLE[level]}`}
    >
      {level}
    </span>
  );
}
