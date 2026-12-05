"use client";

import { useEffect, useRef, useState } from "react";
import { Mic } from "lucide-react";
import { VOICE_MAX_SECONDS } from "@/lib/config";

// Voice button (§15.6): hold to talk, square with 6px radius, board fill, mic + label.
// While recording: redpen dot + mm:ss in mono. No waveform. Stops itself at 60 s.
// The recording goes straight to the server and is never saved there (§10).

export type VoiceResult = {
  id: string;
  transcript: string;
  cleanedText: string;
  status: "pending" | "live";
  checkStatus: "ok" | "possible_error";
  checkReason: string | null;
};

type Phase = "idle" | "starting" | "recording" | "sending";

const MIME_TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
const MIN_MS = 1500;

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

export function VoiceRecorder({
  skillId,
  studentId,
  challengerOf,
  onPosted,
}: {
  skillId: string;
  studentId: string;
  challengerOf: string | null;
  onPosted: (r: VoiceResult) => void;
}) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [supported, setSupported] = useState<boolean | null>(null);

  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const chunks = useRef<Blob[]>([]);
  const startedAt = useRef(0);
  const wantStop = useRef(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  // Mic access needs a secure page (https or localhost).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- browser capability, known only after mount
    setSupported(
      window.isSecureContext && Boolean(navigator.mediaDevices?.getUserMedia) && typeof MediaRecorder !== "undefined",
    );
    return () => cleanup();
  }, []);

  function cleanup() {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  }

  async function start() {
    if (phase !== "idle") return;
    setError(null);
    wantStop.current = false;
    setPhase("starting");
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setPhase("idle");
      setError("Allow the microphone to record, or type your explanation instead.");
      return;
    }
    if (wantStop.current) {
      // Released before the mic was ready.
      cleanup();
      setPhase("idle");
      setError("Hold the button down while you talk.");
      return;
    }

    const mimeType = MIME_TYPES.find((t) => MediaRecorder.isTypeSupported(t));
    const rec = new MediaRecorder(stream.current, mimeType ? { mimeType } : undefined);
    chunks.current = [];
    rec.ondataavailable = (e) => e.data.size > 0 && chunks.current.push(e.data);
    rec.onstop = () => finish(rec.mimeType || mimeType || "audio/webm");
    recorder.current = rec;
    rec.start();
    startedAt.current = Date.now();
    setSeconds(0);
    setPhase("recording");
    timer.current = setInterval(() => {
      const s = Math.floor((Date.now() - startedAt.current) / 1000);
      setSeconds(s);
      if (s >= VOICE_MAX_SECONDS) stop();
    }, 250);
  }

  function stop() {
    wantStop.current = true;
    if (recorder.current?.state === "recording") recorder.current.stop();
  }

  async function finish(mimeType: string) {
    const duration = Date.now() - startedAt.current;
    cleanup();
    recorder.current = null;
    if (duration < MIN_MS) {
      setPhase("idle");
      setError("That was too short. Hold the button the whole time you talk.");
      return;
    }

    setPhase("sending");
    const form = new FormData();
    form.append("audio", new Blob(chunks.current, { type: mimeType }));
    form.append("skillId", skillId);
    form.append("authorStudentId", studentId);
    if (challengerOf) form.append("challengerOf", challengerOf);
    chunks.current = [];

    try {
      const res = await fetch("/api/explanations/voice", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Couldn't post your recording. Try again.");
      onPosted(data as VoiceResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't post your recording. Try again.");
    } finally {
      setPhase("idle");
    }
  }

  if (supported === false) {
    return (
      <p className="rounded border border-rule bg-card p-4 text-[15px] text-ink-soft">
        Voice needs a secure (https) connection on this device. Type your explanation below instead.
      </p>
    );
  }

  const recording = phase === "recording";

  return (
    <div>
      <button
        type="button"
        disabled={phase === "sending" || supported === null}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          start();
        }}
        onPointerUp={stop}
        onPointerCancel={stop}
        onKeyDown={(e) => {
          if ((e.key === " " || e.key === "Enter") && !e.repeat) {
            e.preventDefault();
            start();
          }
        }}
        onKeyUp={(e) => {
          if (e.key === " " || e.key === "Enter") stop();
        }}
        onContextMenu={(e) => e.preventDefault()}
        className="flex h-16 w-full touch-none select-none items-center justify-center gap-3 rounded bg-board text-[16px] font-medium text-chalk disabled:opacity-60"
        aria-label={recording ? "Recording. Release to send." : "Hold to explain, up to 60 seconds"}
      >
        {recording ? (
          <>
            <span className="size-3 rounded-full bg-redpen" aria-hidden />
            <span className="font-mono">{mmss(seconds)}</span>
            <span>Release to send</span>
          </>
        ) : phase === "sending" ? (
          "Writing up what you said…"
        ) : phase === "starting" ? (
          "Starting the mic…"
        ) : (
          <>
            <Mic size={20} strokeWidth={1.5} aria-hidden />
            Hold to explain ({VOICE_MAX_SECONDS}s)
          </>
        )}
      </button>
      {error && (
        <p role="alert" className="mt-2 text-[14px] text-redpen">
          {error}
        </p>
      )}
    </div>
  );
}
