"use client";

// Row of skill choices. Bordered, 4px radius; the selected one is ink-filled.

export function SkillTabs({
  skills,
  selected,
  onSelect,
}: {
  skills: { id: string; name: string }[];
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <div role="tablist" aria-label="Skills" className="flex flex-wrap gap-2">
      {skills.map((s, i) => {
        const active = s.id === selected;
        return (
          <button
            key={s.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onSelect(s.id)}
            className={`min-h-11 rounded-sm border px-3 text-left text-[15px] ${
              active ? "border-ink bg-ink text-paper" : "border-rule bg-card text-ink hover:border-ink-soft"
            }`}
          >
            <span className="mr-2 font-mono text-[13px] opacity-70">{i + 1}</span>
            {s.name}
          </button>
        );
      })}
    </div>
  );
}
