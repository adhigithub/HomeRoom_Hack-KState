"use client";

import { useState } from "react";

// PBM switch (§5.4, §15.6): a physical-looking labeled toggle. ON = pencil.
// Flipping it recomputes credit, rankings and levels for the unit with the other
// rules and saves the setting. Same class, same data, different philosophy.

const RULES = {
  on: "Explanations ranked by how much their readers improved. Credit only when a reader improves more than the class. Levels are earned.",
  off: "The teacher's explanation is pinned first. Credit comes from likes. Everyone keeps the same role.",
};

export function PbmSwitch({
  unitId,
  initialOn,
  onChange,
  showRules = true,
}: {
  unitId: string;
  initialOn: boolean;
  onChange?: (on: boolean) => void;
  showRules?: boolean;
}) {
  const [on, setOn] = useState(initialOn);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function flip() {
    const next = !on;
    setPending(true);
    setError(null);
    setOn(next); // optimistic: the switch moves immediately
    try {
      const res = await fetch(`/api/units/${unitId}/credits?pbm=${next ? "on" : "off"}`, { method: "POST" });
      if (!res.ok) throw new Error((await res.json()).error ?? "Couldn't switch.");
      onChange?.(next);
    } catch (err) {
      setOn(!next);
      setError(err instanceof Error ? err.message : "Couldn't switch.");
    } finally {
      setPending(false);
    }
  }

  const segment = "px-3 py-1.5 text-[12px] font-semibold uppercase tracking-[0.08em] transition-colors duration-150 ease-out";

  return (
    <div className="flex flex-col items-end gap-2">
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label="PBM rules"
        onClick={flip}
        disabled={pending}
        className="inline-flex overflow-hidden rounded-sm border border-ink bg-card disabled:cursor-wait"
      >
        <span className={`${segment} ${on ? "text-ink-soft" : "bg-ink text-chalk"}`}>PBM off</span>
        <span className={`${segment} border-l border-ink ${on ? "bg-pencil text-ink" : "text-ink-soft"}`}>
          PBM on
        </span>
      </button>
      {showRules && (
        <p className="max-w-[340px] text-right text-[13px] leading-snug text-ink-soft" aria-live="polite">
          {pending ? "Recomputing with the new rules…" : RULES[on ? "on" : "off"]}
        </p>
      )}
      {error && (
        <p role="alert" className="text-[13px] text-redpen">
          {error}
        </p>
      )}
    </div>
  );
}
