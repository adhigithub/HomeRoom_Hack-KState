"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { MathText } from "@/components/ui/MathText";
import { SolanaProof } from "@/components/ui/SolanaProof";
import { Wordmark } from "@/components/ui/Wordmark";
import type { MentorState } from "@/lib/nextMission";
import { useHydrated } from "@/lib/useHydrated";
import { useStudentSession } from "@/lib/studentSession";

// The Mentor's choice: three missions for the class's next unit. Tap one, confirm, done.

export function MentorPick({ unitId, topic }: { unitId: string; topic: string }) {
  const hydrated = useHydrated();
  const session = useStudentSession();
  const studentId = session && session.unitId === unitId ? session.studentId : null;

  const [state, setState] = useState<MentorState | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!studentId) return;
    let cancelled = false;
    fetch(`/api/mentor?studentId=${studentId}`, { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "Couldn't load the missions.");
        if (!cancelled) {
          setState(data);
          if (data.pick) setSelected(data.pick.index);
        }
      })
      .catch((err) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
  }, [studentId]);

  async function confirm() {
    if (selected === null || !studentId) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/mentor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId, index: selected }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Couldn't save your pick.");
      setState((s) => (s ? { ...s, pick: data } : s));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save your pick.");
    } finally {
      setSaving(false);
    }
  }

  const header = (
    <header className="flex items-baseline justify-between gap-3 border-b border-chalk/20 pb-3">
      <Wordmark className="text-[20px]" />
      <span className="truncate text-[13px] text-chalk/70">{topic}</span>
    </header>
  );
  const shell = (body: React.ReactNode) => (
    <main className="mx-auto flex w-full max-w-[560px] flex-1 flex-col px-5 py-6">
      {header}
      {body}
    </main>
  );
  const back = (
    <Link
      href={`/learn/${unitId}`}
      className="mt-auto flex h-12 w-full items-center justify-center rounded-sm border border-chalk/40 text-[16px] font-medium"
    >
      Back to my path
    </Link>
  );

  if (!hydrated) return shell(null);
  if (!studentId) {
    return shell(
      <>
        <h1 className="mt-10 font-display text-[28px] font-semibold">Join your class first</h1>
        <Link href="/join" className="mt-6 flex h-12 items-center justify-center rounded-sm bg-chalk text-board">
          Join the class
        </Link>
      </>,
    );
  }
  if (error && !state) return shell(<p className="mt-10 text-[16px]">{error}</p>);
  if (!state) return shell(<p className="mt-10 text-[16px] text-chalk/70">Loading…</p>);

  if (!state.isMentor) {
    return shell(
      <>
        <p className="mt-10 text-[12px] uppercase tracking-[0.08em] text-chalk/70">Next mission</p>
        <h1 className="mt-2 font-display text-[28px] font-semibold leading-tight">A Mentor picks this one</h1>
        <p className="mt-3 text-[16px] leading-relaxed text-chalk/85">
          Master every skill and help classmates improve more than the class average to reach Mentor.
        </p>
        {state.pick && (
          <p className="mt-6 text-[16px]">
            {state.pick.pickedBy ?? "A Mentor"} picked: <span className="font-medium">{state.pick.mission.title}</span>
          </p>
        )}
        <div className="pt-10">{back}</div>
      </>,
    );
  }

  const picked = state.pick && state.pick.index === selected;

  return shell(
    <>
      <p className="rise mt-8 inline-flex w-fit items-center gap-2 rounded-sm border border-pencil bg-pencil/15 px-2 py-0.5 text-[12px] font-medium uppercase tracking-[0.08em] text-pencil">
        Mentor
      </p>
      <h1 className="chalk-write mt-3 font-display text-[30px] font-semibold leading-tight">
        You earned this. Pick what your class learns next.
      </h1>
      <p className="rise mt-2 text-[15px] text-chalk/75" style={{ animationDelay: "900ms" }}>
        Your explanations helped classmates improve, so you get to choose.
      </p>

      <ul className="mt-6 flex flex-col gap-3">
        {state.alternatives.map((m, i) => {
          const on = selected === i;
          return (
            <li key={m.title} className="rise" style={{ animationDelay: `${1100 + i * 250}ms` }}>
              <button
                type="button"
                onClick={() => setSelected(i)}
                aria-pressed={on}
                className={`w-full rounded border p-4 text-left transition-colors duration-150 ${
                  on ? "mentor-glow border-pencil bg-chalk/10" : "border-chalk/25 hover:border-chalk/50"
                }`}
              >
                <span className="flex items-start justify-between gap-3">
                  <span className="font-display text-[20px] font-semibold leading-snug">{m.title}</span>
                  <span
                    className={`mt-1 flex size-5 shrink-0 items-center justify-center rounded-full border ${
                      on ? "border-pencil bg-pencil text-board" : "border-chalk/40"
                    }`}
                    aria-hidden
                  >
                    {on && <Check size={14} strokeWidth={2.5} />}
                  </span>
                </span>
                <span className="mt-2 block text-[15px] leading-relaxed text-chalk/80">
                  <MathText text={m.whyItMattersToYou || m.whyItMatters} />
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      <div className="mt-auto pt-8">
        {picked ? (
          <div className="rounded border border-pencil/60 bg-pencil/10 p-4" role="status">
            <p className="text-[16px]">
              Saved. Your class&apos;s next mission: <span className="font-medium">{state.pick!.mission.title}</span>
            </p>
            <p className="mt-1 text-[14px] text-chalk/75">Your teacher will start it. You can still change your pick.</p>
            {state.pick!.certificateUrl && (
              <div className="mt-3">
                <SolanaProof url={state.pick!.certificateUrl} onBoard />
              </div>
            )}
            <div className="mt-4">{back}</div>
          </div>
        ) : (
          <button
            type="button"
            disabled={selected === null || saving}
            onClick={confirm}
            className="flex h-12 w-full items-center justify-center rounded-sm bg-chalk text-[16px] font-medium text-board disabled:opacity-50"
          >
            {saving ? "Saving…" : selected === null ? "Tap a mission to choose" : "Pick this mission"}
          </button>
        )}
        {error && <p className="mt-2 text-[14px] text-pencil">{error}</p>}
      </div>
    </>,
  );
}
