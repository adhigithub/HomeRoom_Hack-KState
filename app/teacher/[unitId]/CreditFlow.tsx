"use client";

import { useCallback, useEffect, useState } from "react";
import { POLL_INTERVAL_MS } from "@/lib/config";
import type { CreditStory, CreditStoryResult } from "@/lib/creditStory";

// "How credit works": the credit engine (lib/credit.ts) as a picture. For each example,
// two bars: how much the reader improved, and how much the class improved on average.
// The extra part (yellow) is the credit their helper earns. No jargon.

const MAX_STORIES = 3;

const num = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

export function CreditFlow({ unitId }: { unitId: string }) {
  const [data, setData] = useState<CreditStoryResult | null>(null);

  const load = useCallback(async () => {
    const res = await fetch(`/api/units/${unitId}/credit-story`, { cache: "no-store" }).catch(() => null);
    if (res?.ok) setData(await res.json());
  }, [unitId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- first load, then poll
    load();
    const t = setInterval(load, POLL_INTERVAL_MS * 2);
    return () => clearInterval(t);
  }, [load]);

  // The biggest credits, plus one "no credit" example so the rule is clear.
  const credited = data?.stories.filter((s) => s.extra > 0) ?? [];
  const uncredited = data?.stories.find((s) => s.extra <= 0);
  const shown = [...credited.slice(0, uncredited ? MAX_STORIES - 1 : MAX_STORIES), ...(uncredited ? [uncredited] : [])];

  return (
    <section className="rounded-[6px] border border-rule bg-card">
      <header className="border-b border-rule px-5 py-4">
        <h2 className="font-display text-[22px] font-semibold">How credit works</h2>
        <p className="mt-1 max-w-[70ch] text-[16px]">
          When a classmate reads your explanation and then improves <strong className="font-medium">more than the
          class did</strong>, that extra improvement becomes your credit.
        </p>
        <p className="mt-2 flex items-center gap-2 text-[14px] text-ink-soft">
          <span className="inline-block h-3 w-5 rounded-sm bg-pencil" aria-hidden />
          Yellow = the extra. That&apos;s the credit.
        </p>
      </header>

      {data && !data.pbmOn && (
        <p className="border-b border-rule bg-pencil/10 px-5 py-3 text-[14px]">
          PBM is off, so the board is giving credit for likes right now. These examples show what PBM credit would be.
        </p>
      )}

      <div className="px-5 py-2">
        {!data ? (
          <p className="py-3 text-[15px] text-ink-soft">Loading…</p>
        ) : shown.length === 0 ? (
          <p className="py-3 text-[15px] text-ink-soft">
            Examples show up here after a student reads a classmate&apos;s explanation and takes the post-quiz.
            To see it now, use &ldquo;Simulate AI Students&rdquo; above.
          </p>
        ) : (
          <ul className="divide-y divide-rule">
            {shown.map((s, i) => (
              <StoryRow key={`${s.learner}-${s.skill}-${i}`} story={s} />
            ))}
          </ul>
        )}
      </div>

      {data && data.leaders.length > 0 && (
        <p className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-rule px-5 py-4 text-[15px]">
          <span className="text-ink-soft">Credit so far:</span>
          {data.leaders.map((l) => (
            <span key={l.name} className="inline-flex items-center gap-1.5">
              {l.name} <CreditChip value={l.lift} />
            </span>
          ))}
        </p>
      )}
    </section>
  );
}

function CreditChip({ value }: { value: number }) {
  return (
    <span className="rounded-sm border border-pencil/60 bg-pencil/20 px-1.5 py-0.5 font-mono text-[14px] text-[#7a5600]">
      +{num(value)}
    </span>
  );
}

function StoryRow({ story: s }: { story: CreditStory }) {
  const credited = s.extra > 0;
  const students = s.helpers.filter((h) => !h.isTeacher);
  const source = s.helpers.map((h) => (h.isTeacher ? "the teacher's" : `${h.name}'s`)).join(" and ");

  // Both bars share one scale: the number of post-quiz questions on the skill.
  const scale = Math.max(s.post.total, s.delta, s.classAvg, 1);
  const w = (n: number) => `${(Math.max(0, n) / scale) * 100}%`;
  const base = Math.min(Math.max(s.delta, 0), s.classAvg); // the part that only matches the class
  const extra = Math.max(0, s.delta - s.classAvg);
  const improved = s.delta > 0 ? `+${num(s.delta)} question${s.delta === 1 ? "" : "s"}` : "no change";

  return (
    <li className="grid gap-3 py-4 md:grid-cols-[1fr_minmax(240px,1.2fr)_auto] md:items-center md:gap-6">
      <div>
        <p className="text-[16px]">
          <span className="font-medium">{s.learner}</span> read {source} explanation
        </p>
        <p className="mt-0.5 text-[13px] text-ink-soft">{s.skill}</p>
      </div>

      <div className="grid grid-cols-[96px_1fr_auto] items-center gap-x-3 gap-y-1.5 text-[13px]">
        <span>{s.learner} improved</span>
        <div className="flex h-3 overflow-hidden rounded-sm bg-rule/60" aria-hidden>
          <div className="h-full bg-ink-soft/70" style={{ width: w(base) }} />
          <div className="h-full bg-pencil" style={{ width: w(extra) }} />
        </div>
        <span className="font-mono">{improved}</span>

        <span className="text-ink-soft">Class average</span>
        <div className="flex h-3 overflow-hidden rounded-sm bg-rule/60" aria-hidden>
          <div className="h-full bg-ink-soft/70" style={{ width: w(s.classAvg) }} />
        </div>
        <span className="font-mono text-ink-soft">+{num(s.classAvg)}</span>
      </div>

      <div className="text-[15px] md:min-w-[150px] md:text-right">
        {credited && students.length > 0 ? (
          students.map((h) => (
            <p key={h.name} className="flex items-center gap-2 md:justify-end">
              {h.name} earns <CreditChip value={h.amount} />
            </p>
          ))
        ) : credited ? (
          <p className="text-ink-soft">Teachers don&apos;t earn credit</p>
        ) : (
          <p className="text-ink-soft">No extra, no credit</p>
        )}
      </div>
    </li>
  );
}
