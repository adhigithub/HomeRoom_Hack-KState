"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { DISPLAY_NAME_MAX, JOIN_CODE_LENGTH } from "@/lib/config";
import { normalizeJoinCode } from "@/lib/joinCode";
import {
  clearStudentSession,
  saveStudentSession,
  useStudentSession,
} from "@/lib/studentSession";

const inputClass =
  "mt-2 block h-12 w-full rounded border border-rule bg-card px-3 text-[16px] text-ink";

export function JoinForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const codeFromUrl = normalizeJoinCode(searchParams.get("code") ?? "");
  const session = useStudentSession();

  const [code, setCode] = useState(codeFromUrl);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Already joined this unit on this phone (e.g. a refresh of the QR link): don't join twice.
  // Without a code in the link, show the form so a new class can be joined; the last class
  // stays one tap away below the heading.
  const alreadyJoined = session && codeFromUrl && session.joinCode === codeFromUrl ? session : null;
  const lastClass = !codeFromUrl ? session : null;

  if (alreadyJoined) {
    return (
      <section>
        <p className="label">You&apos;re in</p>
        <h1 className="mt-2 font-display text-[32px] font-semibold leading-tight">
          Welcome, {alreadyJoined.name}.
        </h1>
        <p className="mt-3 text-[16px] text-ink-soft">
          First, see the mission your class is working on. Then take a short pre-quiz. It isn&apos;t graded.
        </p>
        <Link
          href={`/mission/${alreadyJoined.unitId}`}
          className="mt-6 flex h-12 w-full items-center justify-center rounded-sm bg-board text-[16px] font-medium text-chalk"
        >
          See your mission
        </Link>
        <div className="mt-8 rounded border border-rule bg-card p-4">
          <p className="label">Join code</p>
          <p className="mt-1 font-mono text-[20px] tracking-[0.12em]">{alreadyJoined.joinCode}</p>
        </div>
        <Link
          href={`/learn/${alreadyJoined.unitId}`}
          className="mt-4 flex h-12 w-full items-center justify-center rounded-sm border border-rule bg-card text-[16px] font-medium text-ink"
        >
          Open the explanation board
        </Link>
        <button
          type="button"
          onClick={() => clearStudentSession()}
          className="mt-8 text-[15px] text-ink-soft underline underline-offset-4"
        >
          Not {alreadyJoined.name}? Join with a different name
        </button>
      </section>
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ joinCode: code, name }),
      });
      const data = await res.json().catch(() => ({ error: "The server didn't answer in time. Try again." }));
      if (!res.ok || !data.unitId) {
        setError(data.error ?? "Couldn't join. Try again.");
        return;
      }
      saveStudentSession({
        studentId: data.studentId,
        unitId: data.unitId,
        name: name.trim().replace(/\s+/g, " "),
        joinCode: normalizeJoinCode(code),
      });
      // Straight to the mission (PBM Vision comes first), then the pre-quiz.
      router.replace(`/mission/${data.unitId}`);
    } catch {
      setError("No connection. Check your Wi-Fi and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <h1 className="font-display text-[32px] font-semibold leading-tight">Join the class</h1>
      <p className="mt-2 text-[16px] text-ink-soft">
        Use the name your class knows you by. No account needed.
      </p>
      {lastClass && (
        <Link
          href={`/mission/${lastClass.unitId}`}
          className="mt-3 inline-block text-[15px] text-board underline underline-offset-4"
        >
          Back to your last class as {lastClass.name} ({lastClass.joinCode})
        </Link>
      )}

      <label className="mt-8 block">
        <span className="label">Join code</span>
        <input
          className={`${inputClass} font-mono uppercase tracking-[0.12em]`}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          maxLength={JOIN_CODE_LENGTH + 2}
          autoCapitalize="characters"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          required
        />
      </label>

      <label className="mt-6 block">
        <span className="label">Your name</span>
        <input
          className={inputClass}
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={DISPLAY_NAME_MAX}
          autoComplete="off"
          autoFocus={Boolean(codeFromUrl)}
          required
        />
      </label>

      {error && (
        <p role="alert" className="mt-4 text-[15px] text-redpen">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="mt-8 h-12 w-full rounded-sm bg-board text-[16px] font-medium text-chalk disabled:opacity-60"
      >
        {submitting ? "Joining…" : "Join"}
      </button>
    </form>
  );
}
