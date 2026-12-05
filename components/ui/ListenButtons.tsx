"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Square, Volume2 } from "lucide-react";
import { LISTEN_LANGUAGES, type ListenLanguage } from "@/lib/config";
import { AudioBars } from "./AudioBars";

// Listen (§9): stock ElevenLabs voice; "Listen in Spanish" is translated by the AI first.
// Text-labeled buttons, not icon-only (§15.9). While playing: level bars that follow the
// real voice and a progress line, so it's clear what's happening and how long is left.

type State = { lang: ListenLanguage; phase: "translating" | "loading" | "playing" } | null;

export function ListenButtons({ explanationId, enabled = true }: { explanationId: string; enabled?: boolean }) {
  const [state, setState] = useState<State>(null);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const urlRef = useRef<string | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const requestRef = useRef(0);

  function stop() {
    requestRef.current += 1; // ignore any request still in flight
    audioRef.current?.pause();
    audioRef.current = null;
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = null;
    ctxRef.current?.close().catch(() => {});
    ctxRef.current = null;
    setAnalyser(null);
    setProgress(0);
    setState(null);
  }

  // Stop when the card changes or unmounts.
  useEffect(() => stop, [explanationId]);

  async function play(lang: ListenLanguage) {
    if (state?.lang === lang) return stop();
    stop();
    const request = requestRef.current;
    setError(null);
    // Other languages are translated first, then voiced (one request; labels follow that order).
    setState({ lang, phase: lang === "en" ? "loading" : "translating" });
    const nextLabel = lang === "en" ? null : setTimeout(() => {
      if (requestRef.current === request) setState({ lang, phase: "loading" });
    }, 1200);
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
      const blob = await res.blob();
      if (requestRef.current !== request) return; // stopped while loading
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audioRef.current = audio;
      urlRef.current = url;
      audio.onended = stop;
      audio.ontimeupdate = () => audio.duration && setProgress(audio.currentTime / audio.duration);

      // Route the voice through an analyser for the level bars (it still plays normally).
      try {
        const ctx = new AudioContext();
        const node = ctx.createAnalyser();
        node.fftSize = 64;
        node.smoothingTimeConstant = 0.7;
        ctx.createMediaElementSource(audio).connect(node);
        node.connect(ctx.destination);
        ctxRef.current = ctx;
        setAnalyser(node);
      } catch {
        // No bars is fine; the audio element plays on its own.
      }

      await audio.play();
      setState({ lang, phase: "playing" });
    } catch (err) {
      if (requestRef.current !== request) return;
      stop();
      setError(err instanceof Error ? err.message : "Couldn't play this right now.");
    } finally {
      if (nextLabel) clearTimeout(nextLabel);
    }
  }

  if (!enabled) return null;

  const playing = state?.phase === "playing";

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        {LISTEN_LANGUAGES.map(({ code, label }) => {
          const active = state?.lang === code;
          return (
            <button
              key={code}
              type="button"
              onClick={() => play(code)}
              aria-pressed={active}
              className={`inline-flex min-h-11 items-center gap-2 rounded-sm border px-3 text-[15px] font-medium transition-colors duration-150 ${
                active ? "border-board bg-board text-chalk" : "border-rule bg-card text-ink hover:border-ink-soft"
              }`}
            >
              {active && state.phase !== "playing" ? (
                <Loader2 size={18} strokeWidth={1.5} className="animate-spin" aria-hidden />
              ) : active ? (
                <AudioBars analyser={analyser} height={16} />
              ) : (
                <Volume2 size={18} strokeWidth={1.5} aria-hidden />
              )}
              {active
                ? state.phase === "translating"
                  ? "Translating…"
                  : state.phase === "loading"
                    ? "Getting the voice…"
                    : "Stop"
                : label}
              {active && playing && <Square size={12} strokeWidth={2} className="fill-current" aria-hidden />}
            </button>
          );
        })}
        {state && <span className="text-[12px] text-ink-soft">Voice by ElevenLabs</span>}
      </div>
      {playing && (
        <div className="mt-2 h-[3px] overflow-hidden rounded-full bg-rule" aria-hidden>
          <div className="h-full bg-board transition-[width] duration-200 ease-linear" style={{ width: `${progress * 100}%` }} />
        </div>
      )}
      {error && <p className="mt-2 text-[14px] text-redpen">{error}</p>}
    </div>
  );
}
