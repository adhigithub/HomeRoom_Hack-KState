"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { POLL_INTERVAL_MS } from "@/lib/config";
import type { PbmStats } from "@/lib/pbm";

// Live PBM tracker: one row per Koch PBM dimension (see lib/pbm.ts for how each is measured).

const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0);

export function PbmTracker({ unitId }: { unitId: string }) {
  const [stats, setStats] = useState<PbmStats | null>(null);
  const [busy, setBusy] = useState<"add" | "remove" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch(`/api/units/${unitId}/pbm`, { cache: "no-store" }).catch(() => null);
    if (res?.ok) setStats(await res.json());
  }, [unitId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- first load, then poll
    load();
    const t = setInterval(load, POLL_INTERVAL_MS);
    return () => clearInterval(t);
  }, [load]);

  async function demo(action: "add" | "remove") {
    setBusy(action);
    setError(null);
    const res = await fetch(`/api/units/${unitId}/demo`, { method: action === "add" ? "POST" : "DELETE" }).catch(() => null);
    if (!res?.ok) setError((await res?.json().catch(() => null))?.error ?? "Something went wrong. Try again.");
    await load();
    setBusy(null);
  }

  const s = stats;
  const n = s?.students ?? 0;
  const v = s?.vision;

  // Order and wording follow Koch's five dimensions (principlebasedmanagement.com).
  const rows = s
    ? [
        {
          pillar: "Vision",
          koch: "Create value for others by closing gaps.",
          value: v?.gapClosedPct == null ? "—" : `${v.gapClosedPct}%`,
          detail:
            v?.gapClosedPct == null
              ? `of missed points recovered (after the post-quiz) · ${s.vision.accepted}/${n} accepted the mission`
              : `of missed points recovered · ${v.prePct}% → ${v.postPct}% · ${s.vision.accepted}/${n} accepted the mission`,
          fill: v?.gapClosedPct ?? 0,
        },
        {
          pillar: "Virtue & Talents",
          koch: "Contribution motivated, with integrity and humility.",
          value: `${s.virtue.contributors}/${n}`,
          detail: `contributed an explanation · ${s.virtue.caught} possible errors caught, ${s.virtue.waiting} waiting for you · ${s.virtue.honestConfused} honest "still confused"`,
          fill: pct(s.virtue.contributors, n),
        },
        {
          pillar: "Knowledge",
          koch: "Share knowledge, invite challenge, use measures.",
          value: `${s.knowledge.tested}/${s.knowledge.shared}`,
          detail: `explanations tested by a reader's post-quiz · ${s.knowledge.challenged} challenged with "I can explain this better"`,
          fill: pct(s.knowledge.tested, s.knowledge.shared),
        },
        {
          pillar: "Comparative Advantage",
          koch: "Divide work by strengths; decision rights are earned.",
          value: `${s.advantage.explaining}/${s.advantage.explaining + s.advantage.learning}`,
          detail: `skills students explain (the rest they learn) · decision rights earned: ${s.advantage.explainers} Explainer, ${s.advantage.mentors} Mentor`,
          fill: pct(s.advantage.explaining, s.advantage.explaining + s.advantage.learning),
        },
        {
          pillar: "Motivation",
          koch: "Reward value created, not activities.",
          value: s.motivation.pbmOn ? `+${s.motivation.lift.toFixed(1)}` : `${s.motivation.lift}`,
          detail: s.motivation.pbmOn
            ? `credit earned: classmates improved more than the class after reading their explanations · ${s.motivation.earners} students earned it · ${s.motivation.gotItTaps} "Got it" taps (activity, not counted)`
            : `likes (PBM is off: credit for popularity, like classrooms today) · ${s.motivation.earners} students credited`,
          fill: pct(s.motivation.earners, n),
        },
      ]
    : [];

  return (
    <section className="rounded-[6px] border border-rule bg-card">
      <header className="flex flex-wrap items-baseline justify-between gap-2 border-b border-rule px-5 py-4">
        <div>
          <h2 className="font-display text-[22px] font-semibold">PBM in this class</h2>
          <p className="mt-0.5 text-[14px] text-ink-soft">
            Koch&apos;s five dimensions, measured from what students actually do. Updates live.
          </p>
        </div>
        <span className="font-mono text-[13px] text-ink-soft">
          {n} student{n === 1 ? "" : "s"}
          {s?.demoStudents ? ` · ${s.demoStudents} demo` : ""}
        </span>
      </header>

      {!s ? (
        <p className="px-5 py-6 text-[15px] text-ink-soft">Loading…</p>
      ) : (
        <ul className="divide-y divide-rule">
          {rows.map((r) => (
            <li key={r.pillar} className="grid gap-x-6 gap-y-1 px-5 py-4 md:grid-cols-[220px_120px_1fr] md:items-center">
              <div>
                <p className="text-[16px] font-medium">{r.pillar}</p>
                <p className="text-[13px] text-ink-soft">{r.koch}</p>
              </div>
              <p className="font-mono text-[26px] leading-none">{r.value}</p>
              <div>
                <p className="text-[14px] text-ink-soft">{r.detail}</p>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-rule" aria-hidden>
                  <div className="h-full bg-board transition-[width] duration-500" style={{ width: `${r.fill}%` }} />
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      <footer className="flex flex-wrap items-center gap-3 border-t border-rule px-5 py-4">
        <span className="text-[14px] text-ink-soft">Demo:</span>
        <Button variant="secondary" disabled={busy !== null} onClick={() => demo("add")}>
          {busy === "add" ? "Writing demo explanations…" : s?.demoStudents ? "Refresh demo classmates" : "Add demo classmates"}
        </Button>
        {Boolean(s?.demoStudents) && (
          <Button variant="secondary" disabled={busy !== null} onClick={() => demo("remove")}>
            {busy === "remove" ? "Removing…" : "Remove demo data"}
          </Button>
        )}
        {error && (
          <p role="alert" className="w-full text-[14px] text-redpen">
            {error}
          </p>
        )}
      </footer>
    </section>
  );
}
