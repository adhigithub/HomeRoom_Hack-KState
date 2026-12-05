"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Square, Volume2 } from "lucide-react";
import { LISTEN_LANGUAGES, type ListenLanguage } from "@/lib/config";

// Listen (§9): stock ElevenLabs voice; "Listen in Spanish" is translated by Gemini first.
// Text-labeled buttons, not icon-only (§15.9).

type State = { lang: ListenLanguage; phase: "loading" | "playing" } | null;

export function ListenButtons({ explanationId, enabled = true }: { explanationId: string; enabled?: boolean }) {
  const [state, setState] = useState<State>(null);
  const [error, setError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const urlRef = useRef<string | null>(null);

  function stop() {
    audioRef.current?.pause();
    audioRef.current = null;
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = null;
    setState(null);
  }

  // Stop when the card changes or unmounts.
  useEffect(() => stop, [explanationId]);

  async function play(lang: ListenLanguage) {
    if (state?.lang === lang) return stop();
    stop();
    setError(null);
    setState({ lang, phase: "loading" });
    try {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ explanationId, language: lang }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Couldn't play this right now.");
      }
      const url = URL.createObjectURL(await res.blob());
      const audio = new Audio(url);
      audioRef.current = audio;
      urlRef.current = url;
      audio.onended = stop;
      await audio.play();
      setState({ lang, phase: "playing" });
    } catch (err) {
      stop();
      setError(err instanceof Error ? err.message : "Couldn't play this right now.");
    }
  }

  if (!enabled) return null;

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {LISTEN_LANGUAGES.map(({ code, label }) => {
          const active = state?.lang === code;
          return (
            <button
              key={code}
              type="button"
              onClick={() => play(code)}
              aria-pressed={active}
              className="inline-flex min-h-11 items-center gap-2 rounded-sm border border-rule bg-card px-3 text-[15px] font-medium text-ink hover:border-ink-soft"
            >
              {active && state.phase === "loading" ? (
                <Loader2 size={18} strokeWidth={1.5} className="animate-spin" aria-hidden />
              ) : active ? (
                <Square size={16} strokeWidth={1.5} aria-hidden />
              ) : (
                <Volume2 size={18} strokeWidth={1.5} aria-hidden />
              )}
              {active ? (state.phase === "loading" ? "Getting audio…" : "Stop") : label}
            </button>
          );
        })}
      </div>
      {error && <p className="mt-2 text-[14px] text-redpen">{error}</p>}
    </div>
  );
}
