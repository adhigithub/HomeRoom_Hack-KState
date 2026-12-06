"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { CoachPanel } from "@/components/ui/CoachPanel";
import { ExplanationComposer, type PostResult } from "@/components/ui/ExplanationComposer";
import { LevelBadge } from "@/components/ui/LevelBadge";
import { ListenButtons } from "@/components/ui/ListenButtons";
import { MathText } from "@/components/ui/MathText";
import { StudentHeader } from "@/components/ui/StudentHeader";
import { VoiceRecorder, type VoiceResult } from "@/components/ui/VoiceRecorder";
import { useHydrated } from "@/lib/useHydrated";
import { useStudentSession } from "@/lib/studentSession";
import type { ExplanationItem } from "@/lib/useExplanations";
import { SkillQuestions } from "./SkillQuestions";

type Mode = "learn" | "explain";

const primary =
  "flex h-12 w-full items-center justify-center rounded-sm bg-board text-[16px] font-medium text-chalk disabled:opacity-60";
const secondary =
  "flex h-12 w-full items-center justify-center rounded-sm border border-rule bg-card text-[16px] font-medium text-ink disabled:opacity-60";
const textLink = "text-[15px] text-ink-soft underline underline-offset-4";

export function SkillStep({
  unitId,
  topic,
  missionTitle,
  skill,
  initialMode,
  voiceEnabled,
}: {
  unitId: string;
  topic: string;
  missionTitle: string;
  skill: { id: string; name: string };
  initialMode: Mode;
  voiceEnabled: boolean;
}) {
  const hydrated = useHydrated();
  const session = useStudentSession();
  const studentId = session && session.unitId === unitId ? session.studentId : null;

  const [mode, setMode] = useState<Mode>(initialMode);
  const [challenging, setChallenging] = useState<{ id: string; authorName: string } | null>(null);

  const header = <StudentHeader unitName={topic} studentName={session?.name} />;
  if (!hydrated) return header;
  if (!studentId) {
    return (
      <>
        {header}
        <main className="mx-auto w-full max-w-[480px] px-4 py-8">
          <h1 className="font-display text-[28px] font-semibold leading-tight">Join your class first</h1>
          <Link href="/join" className={`${primary} mt-6`}>
            Join the class
          </Link>
        </main>
      </>
    );
  }

  return (
    <>
      {header}
      <main className="mx-auto w-full max-w-[480px] px-4 py-6">
        <Link href={`/learn/${unitId}`} className="inline-flex items-center gap-1.5 text-[15px] text-ink-soft">
          <ArrowLeft size={18} strokeWidth={1.5} aria-hidden />
          Your path
        </Link>

        <p className="label mt-6">{mode === "learn" ? "Learn" : "Explain"}</p>
        <h1 className="mt-1 font-display text-[28px] font-semibold leading-tight">{skill.name}</h1>
        <p className="mt-1 text-[14px] text-ink-soft">For your mission: {missionTitle}</p>

        <div className="mt-6">
          {mode === "learn" ? (
            <LearnStep
              unitId={unitId}
              skillId={skill.id}
              studentId={studentId}
              voiceEnabled={voiceEnabled}
              onChallenge={(target) => {
                setChallenging(target);
                setMode("explain");
              }}
            />
          ) : (
            <ExplainStep
              unitId={unitId}
              skill={skill}
              studentId={studentId}
              challenging={challenging}
              onCancelChallenge={() => setChallenging(null)}
              voiceEnabled={voiceEnabled}
            />
          )}
        </div>

        <SkillQuestions studentId={studentId} skillId={skill.id} mode={mode} />

        <p className="mt-10 border-t border-rule pt-4 text-center">
          {mode === "learn" ? (
            <button type="button" className={textLink} onClick={() => setMode("explain")}>
              Already know this? Explain it instead
            </button>
          ) : (
            <button
              type="button"
              className={textLink}
              onClick={() => {
                setChallenging(null);
                setMode("learn");
              }}
            >
              Not sure yet? Learn it from a classmate first
            </button>
          )}
        </p>
      </main>
    </>
  );
}

// Learn: one explanation at a time, best first. "Got it" finishes the step;
// "Still confused" shows the next one. Both are recorded for the teacher and ranking.
function LearnStep({
  unitId,
  skillId,
  studentId,
  voiceEnabled,
  onChallenge,
}: {
  unitId: string;
  skillId: string;
  studentId: string;
  voiceEnabled: boolean;
  onChallenge: (target: { id: string; authorName: string }) => void;
}) {
  const [queue, setQueue] = useState<ExplanationItem[] | null>(null);
  const [index, setIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [gotIt, setGotIt] = useState(false);
  const logged = useRef(new Set<string>());

  // Load once (no polling), so the explanation doesn't change while it's being read.
  useEffect(() => {
    let cancelled = false;
    fetch(`/api/explanations?skillId=${skillId}&studentId=${studentId}&pbm=on`, { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "Couldn't load explanations.");
        const readable = (data as ExplanationItem[]).filter(
          (e) => e.status === "live" && e.authorStudentId !== studentId,
        );
        if (!cancelled) setQueue(readable);
      })
      .catch((err) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
  }, [skillId, studentId]);

  const current = queue?.[index] ?? null;

  // Showing an explanation = opening it. Log it once for the credit engine.
  useEffect(() => {
    if (!current || logged.current.has(current.id)) return;
    logged.current.add(current.id);
    fetch("/api/views", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ explanationId: current.id, studentId }),
    }).catch(() => {});
  }, [current, studentId]);

  async function answer(helped: boolean) {
    if (!current) return;
    setBusy(true);
    await fetch("/api/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ explanationId: current.id, studentId, helped }),
    }).catch(() => {});
    setBusy(false);
    if (helped) setGotIt(true);
    else setIndex((i) => i + 1);
  }

  // Study coach under the explanation: "Read Priya's explanation" jumps to it here,
  // so the effect above logs the view and Priya can earn credit.
  const withCoach = (node: React.ReactNode) => (
    <>
      {node}
      <div className="mt-8">
        <CoachPanel
          skillId={skillId}
          studentId={studentId}
          voiceEnabled={voiceEnabled}
          onOpenExplanation={(id) => {
            const i = queue?.findIndex((e) => e.id === id) ?? -1;
            if (i < 0) return;
            setIndex(i);
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
        />
      </div>
    </>
  );

  if (error) return <p className="text-[15px] text-redpen">{error}</p>;
  if (!queue) return <p className="text-[15px] text-ink-soft">Finding the best explanation…</p>;

  if (gotIt) {
    return (
      <div>
        <p className="text-[18px] font-medium text-pass">Step done.</p>
        <p className="mt-2 text-[15px] text-ink-soft">
          Your classmate&apos;s explanation helped. They&apos;ll get credit if your post-quiz improves.
        </p>
        <Link href={`/learn/${unitId}`} className={`${primary} mt-6`}>
          Back to your path
        </Link>
      </div>
    );
  }

  if (queue.length === 0) {
    return withCoach(
      <div>
        <p className="text-[16px]">No one has explained this yet.</p>
        <p className="mt-2 text-[15px] text-ink-soft">Check back in a minute, or ask your teacher.</p>
        <Link href={`/learn/${unitId}`} className={`${secondary} mt-6`}>
          Back to your path
        </Link>
      </div>
    );
  }

  if (!current) {
    return withCoach(
      <div>
        <p className="text-[16px]">That&apos;s every explanation for this skill so far.</p>
        <p className="mt-2 text-[15px] text-ink-soft">
          Ask your teacher, or come back later. New ones show up as classmates post them.
        </p>
        <button type="button" onClick={() => setIndex(0)} className={`${secondary} mt-6`}>
          Read them again
        </button>
      </div>
    );
  }

  return withCoach(
    <div>
      <article className="rounded border border-rule bg-card p-5">
        <header className="flex items-center gap-2">
          <span className="text-[15px] font-medium">{current.authorName}</span>
          {current.authorLevel && <LevelBadge level={current.authorLevel} />}
          <span className="ml-auto font-mono text-[13px] text-ink-soft">
            {index + 1} of {queue.length}
          </span>
        </header>
        <p className="mt-4 whitespace-pre-line text-[17px] leading-relaxed">
          <MathText text={current.text} />
        </p>
        <div className="mt-4 border-t border-rule pt-4">
          <ListenButtons explanationId={current.id} enabled={voiceEnabled} />
        </div>
      </article>

      <div className="mt-6 flex flex-col gap-3">
        <button type="button" disabled={busy} onClick={() => answer(true)} className={primary}>
          Got it
        </button>
        <button type="button" disabled={busy} onClick={() => answer(false)} className={secondary}>
          Still confused, show another
        </button>
      </div>

      <p className="mt-6 text-center">
        <button
          type="button"
          className={textLink}
          onClick={() => onChallenge({ id: current.id, authorName: current.authorName })}
        >
          I can explain this better
        </button>
      </p>
    </div>
  );
}

// Explain: one prompt, one box. Learners' posts wait for the teacher; Explainers' go live.
function ExplainStep({
  unitId,
  skill,
  studentId,
  challenging,
  onCancelChallenge,
  voiceEnabled,
}: {
  unitId: string;
  skill: { id: string; name: string };
  studentId: string;
  challenging: { id: string; authorName: string } | null;
  onCancelChallenge: () => void;
  voiceEnabled: boolean;
}) {
  const [posted, setPosted] = useState<(PostResult & { cleanedText?: string }) | null>(null);

  async function submit(text: string, challengerOf: string | null): Promise<PostResult> {
    const res = await fetch("/api/explanations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        skillId: skill.id,
        authorStudentId: studentId,
        text,
        challengerOf: challengerOf ?? undefined,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error ?? "Couldn't post. Try again.");
    setPosted(data);
    return data as PostResult;
  }

  if (posted) {
    return (
      <div>
        <p className="text-[18px] font-medium text-pass">Step done.</p>
        {posted.cleanedText && (
          <div className="mt-4 rounded border border-rule bg-card p-4">
            <p className="label">What we wrote from your recording</p>
            <p className="mt-2 text-[16px] leading-relaxed">
              <MathText text={posted.cleanedText} />
            </p>
          </div>
        )}
        {posted.checkStatus === "possible_error" && (
          <p className="mt-4 text-[15px] text-redpen">
            Possible error{posted.checkReason ? `: ${posted.checkReason}` : ""}. Your teacher will check it
            before classmates see it.
          </p>
        )}
        <p className="mt-2 text-[15px] text-ink-soft">
          {posted.status === "pending"
            ? "Your teacher will review it, then classmates who missed this skill will see it."
            : "It's live. Classmates who missed this skill will see it."}{" "}
          You earn credit when it helps them improve.
        </p>
        <Link href={`/learn/${unitId}`} className={`${primary} mt-6`}>
          Back to your path
        </Link>
      </div>
    );
  }

  return (
    <div>
      <p className="text-[16px] leading-relaxed">
        {challenging
          ? `Write a clearer explanation than ${challenging.authorName}'s. The post-quiz decides which one helped more.`
          : "Explain it for a classmate who missed it. What's the key idea? Where do people slip?"}
      </p>
      {voiceEnabled && (
        <div className="mt-4">
          <VoiceRecorder
            skillId={skill.id}
            studentId={studentId}
            challengerOf={challenging?.id ?? null}
            onPosted={(r: VoiceResult) => setPosted(r)}
          />
          <p className="mt-4 text-center text-[13px] uppercase tracking-[0.08em] text-ink-soft">or type it</p>
        </div>
      )}
      <div className="mt-4">
        <ExplanationComposer
          skillName={skill.name}
          challenging={challenging}
          onCancelChallenge={onCancelChallenge}
          submit={submit}
          compact
        />
      </div>
    </div>
  );
}
