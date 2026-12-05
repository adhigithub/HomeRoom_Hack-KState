"use client";

import { forwardRef, useState, type FormEvent } from "react";
import { EXPLANATION_MAX_CHARS } from "@/lib/config";

export type PostResult = { status: "pending" | "live"; checkStatus: string; checkReason: string | null };

// Write an explanation (typed). Voice input is added beside this later.
export const ExplanationComposer = forwardRef<
  HTMLTextAreaElement,
  {
    skillName: string;
    challenging: { id: string; authorName: string } | null;
    onCancelChallenge: () => void;
    submit: (text: string, challengerOf: string | null) => Promise<PostResult>;
    placeholder?: string;
    /** Hide the heading when the page already shows the skill name. */
    compact?: boolean;
  }
>(function ExplanationComposer({ skillName, challenging, onCancelChallenge, submit, placeholder, compact }, ref) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result = await submit(text, challenging?.id ?? null);
      setText("");
      onCancelChallenge();
      setNotice(
        result.status === "pending"
          ? "Posted. Your teacher will review it before classmates see it."
          : "Posted. It's live for your class.",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't post. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="rounded border border-rule bg-card p-4">
      {!compact && (
        <>
          <p className="label">{challenging ? "Explain it better" : "Explain this skill"}</p>
          <h2 className="mt-1 font-display text-[22px] font-semibold leading-tight">{skillName}</h2>
        </>
      )}

      {challenging && !compact && (
        <p className="mt-2 flex flex-wrap items-baseline gap-x-3 text-[14px] text-ink-soft">
          Challenging {challenging.authorName}&apos;s explanation. The post-quiz decides which helped more.
          <button type="button" onClick={onCancelChallenge} className="underline underline-offset-4">
            Cancel
          </button>
        </p>
      )}

      {challenging && compact && (
        <p className="text-[14px] text-ink-soft">
          Challenging {challenging.authorName}.{" "}
          <button type="button" onClick={onCancelChallenge} className="underline underline-offset-4">
            Cancel
          </button>
        </p>
      )}

      <label className={`${compact && !challenging ? "" : "mt-3"} block`}>
        <span className="sr-only">Your explanation</span>
        <textarea
          ref={ref}
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={EXPLANATION_MAX_CHARS}
          rows={5}
          placeholder={placeholder ?? "Explain it the way you'd tell a friend. What's the key idea? Where do people slip?"}
          className="block w-full resize-y rounded border border-rule bg-paper/40 p-3 text-[16px] leading-relaxed text-ink placeholder:text-ink-soft/70"
        />
      </label>
      <p className="mt-1 text-right font-mono text-[12px] text-ink-soft">
        {text.length}/{EXPLANATION_MAX_CHARS}
      </p>

      {error && (
        <p role="alert" className="mt-2 text-[15px] text-redpen">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="mt-2 text-[15px] text-pass">
          {notice}
        </p>
      )}

      <button
        type="submit"
        disabled={busy || text.trim().length === 0}
        className="mt-3 h-12 w-full rounded-sm bg-board text-[16px] font-medium text-chalk disabled:opacity-60"
      >
        {busy ? "Posting…" : "Post explanation"}
      </button>
    </form>
  );
});
