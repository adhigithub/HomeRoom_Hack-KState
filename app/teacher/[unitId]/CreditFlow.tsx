"use client";

import { useCallback, useEffect, useState } from "react";
import { POLL_INTERVAL_MS } from "@/lib/config";
import type { CreditStory, CreditStoryResult } from "@/lib/creditStory";

// "How credit works": the credit engine (lib/credit.ts) in plain sentences, using real
// examples from this class. One rule, a few examples, and who has earned credit so far.

const MAX_STORIES = 3;

const num = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
const questions = (n: number) => `${num(n)} more question${n === 1 ? "" : "s"} right`;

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
          A student earns credit when a classmate reads their explanation and then does{" "}
          <strong className="font-medium">better on the post-quiz than the class average</strong>. Likes don&apos;t count.
        </p>
      </header>

      {data && !data.pbmOn && (
        <p className="border-b border-rule bg-pencil/10 px-5 py-3 text-[14px]">
          PBM is off, so the board is giving credit for likes right now. These examples show what PBM credit would be.
        </p>
      )}

      <div className="px-5 py-5">
        {!data ? (
          <p className="text-[15px] text-ink-soft">Loading…</p>
        ) : shown.length === 0 ? (
          <p className="text-[15px] text-ink-soft">
            Examples show up here after a student reads a classmate&apos;s explanation and takes the post-quiz.
            To see it now, use &ldquo;Add demo classmates&rdquo; above.
          </p>
        ) : (
          <ul className="flex flex-col divide-y divide-rule">
            {shown.map((s, i) => (
              <StoryRow key={`${s.learner}-${s.skill}-${i}`} story={s} />
            ))}
          </ul>
        )}

        {data && data.leaders.length > 0 && (
          <p className="mt-4 flex flex-wrap items-center gap-2 border-t border-rule pt-4 text-[14px]">
            <span className="text-ink-soft">Credit so far:</span>
            {data.leaders.map((l) => (
              <span key={l.name} className="inline-flex items-center gap-1.5">
                {l.name} <CreditChip value={l.lift} />
              </span>
            ))}
          </p>
        )}
      </div>
    </section>
  );
}

function CreditChip({ value }: { value: number }) {
  return (
    <span className="rounded-sm border border-pencil/60 bg-pencil/15 px-1.5 py-0.5 font-mono text-[13px] text-[#7a5600]">
      +{num(value)}
    </span>
  );
}

function StoryRow({ story: s }: { story: CreditStory }) {
  const credited = s.extra > 0;
  const students = s.helpers.filter((h) => !h.isTeacher);
  const source = s.helpers.map((h) => (h.isTeacher ? "the teacher's" : `${h.name}'s`)).join(" and ");

  let sentence: string;
  if (s.delta <= 0) sentence = `${s.learner} read ${source} explanation but didn't improve.`;
  else if (!credited) sentence = `${s.learner} read ${source} explanation and improved, but only as much as the class did.`;
  else
    sentence = `${s.learner} read ${source} explanation, then got ${questions(s.delta)}. That beat the class average by ${num(s.extra)}.`;

  return (
    <li className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div>
        <p className="text-[16px] leading-snug">{sentence}</p>
        <p className="mt-0.5 text-[13px] text-ink-soft">{s.skill}</p>
      </div>
      <div className="shrink-0 text-[15px] sm:text-right">
        {credited && students.length > 0 ? (
          students.map((h) => (
            <p key={h.name} className="flex items-center gap-2 sm:justify-end">
              {h.name} earns <CreditChip value={h.amount} />
            </p>
          ))
        ) : (
          <p className="text-ink-soft">{credited ? "Teachers don't earn credit" : "No credit"}</p>
        )}
      </div>
    </li>
  );
}
