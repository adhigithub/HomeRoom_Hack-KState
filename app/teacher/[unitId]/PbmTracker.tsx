"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { POLL_INTERVAL_MS } from "@/lib/config";
import type { PbmStats } from "@/lib/pbm";

// Live PBM tracker: one row per pillar, each a number the class's own actions move.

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
  const k = s?.knowledge;

  const rows = s
    ? [
        {
          pillar: "Vision",
          meaning: "Students know what they're learning and why.",
          value: `${s.vision.accepted}/${n}`,
          detail: `accepted the mission (${pct(s.vision.accepted, n)}%)`,
          fill: pct(s.vision.accepted, n),
        },
        {
          pillar: "Knowledge",
          meaning: "Real learning, measured pre-quiz to post-quiz.",
          value: k?.gainPts == null ? "—" : `${k.gainPts >= 0 ? "+" : ""}${k.gainPts} pts`,
          detail:
            k?.gainPts == null
              ? "shows once students finish the post-quiz"
              : `${k.prePct}% → ${k.postPct}% · ${k.improved} of ${k.measured} improved`,
          fill: k?.postPct ?? 0,
        },
        {
          pillar: "Comparative Advantage",
          meaning: "Each student explains what they know, learns what they don't.",
          value: `${s.advantage.explaining}`,
          detail: `skills being explained · ${s.advantage.learning} being learned · ${s.advantage.explainers} Explainers, ${s.advantage.mentors} Mentors`,
          fill: pct(s.advantage.explaining, s.advantage.explaining + s.advantage.learning),
        },
        {
          pillar: "Motivation",
          meaning: "Credit comes from helping classmates learn.",
          value: `${s.motivation.helped}`,
          detail: `"Got it" from ${s.motivation.studentsHelped} classmates · ${s.motivation.explanationsWritten} explanations written · ${s.motivation.challengers} "I can explain this better"`,
          fill: pct(s.motivation.studentsHelped, n),
        },
        {
          pillar: "Virtue & Talents",
          meaning: "Accurate, honest help, checked by AI and the teacher.",
          value: `${s.virtue.live}`,
          detail: `explanations live · ${s.virtue.caught} possible errors caught · ${s.virtue.waiting} waiting for you`,
          fill: pct(s.virtue.live, s.virtue.live + s.virtue.waiting + s.virtue.hidden),
        },
      ]
    : [];

  return (
    <section className="rounded-[6px] border border-rule bg-card">
      <header className="flex flex-wrap items-baseline justify-between gap-2 border-b border-rule px-5 py-4">
        <div>
          <h2 className="font-display text-[22px] font-semibold">PBM in this class</h2>
          <p className="mt-0.5 text-[14px] text-ink-soft">Updates live as students work.</p>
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
                <p className="text-[13px] text-ink-soft">{r.meaning}</p>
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
