"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, Loader2, Mic, Send, Square, Volume2, VolumeX } from "lucide-react";
import { VOICE_MAX_SECONDS } from "@/lib/config";
import { AudioBars } from "./AudioBars";
import { MathText } from "./MathText";

// Study coach (Learn step): ask by typing or by holding the mic (ElevenLabs Scribe); replies can be
// read aloud (ElevenLabs TTS, stock voice). The coach gives a hint and points to the best classmate
// explanation; "Read it" opens that explanation on the page, which logs the view for credit.
// Audio is sent to the server and never stored (§10).

type Msg = {
  id: number;
  role: "student" | "coach";
  text: string;
  spoken?: string;
  explanation?: { id: string; authorName: string } | null;
  error?: boolean;
};

const MIME_TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
const MIN_MS = 1000;
const AUTO_SPEAK_KEY = "homeroom.coach.autoSpeak";

// Read replies aloud: on by default, remembered on this device.
function readAutoSpeak(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(AUTO_SPEAK_KEY) !== "off";
  } catch {
    return true;
  }
}

export function CoachPanel({
  skillId,
  studentId,
  voiceEnabled,
  onOpenExplanation,
}: {
  skillId: string;
  studentId: string;
  voiceEnabled: boolean;
  onOpenExplanation: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [micOk, setMicOk] = useState(false);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const [playing, setPlaying] = useState<number | null>(null);
  const [loadingVoice, setLoadingVoice] = useState<number | null>(null);
  const [autoSpeak, setAutoSpeak] = useState(readAutoSpeak);
  // Read when a reply arrives, so flipping the switch mid-question still counts.
  const autoSpeakRef = useRef(autoSpeak);

  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const ctx = useRef<AudioContext | null>(null);
  const chunks = useRef<Blob[]>([]);
  const startedAt = useRef(0);
  const wantStop = useRef(false);
  const limit = useRef<ReturnType<typeof setTimeout> | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const audioUrl = useRef<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const nextId = useRef(0);
  const add = (m: Omit<Msg, "id">) => {
    const id = nextId.current++;
    setMessages((list) => [...list, { ...m, id }]);
    return id;
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- browser capability, known only after mount
    setMicOk(
      voiceEnabled &&
        window.isSecureContext &&
        Boolean(navigator.mediaDevices?.getUserMedia) &&
        typeof MediaRecorder !== "undefined",
    );
    return () => {
      releaseMic();
      stopAudio();
    };
  }, [voiceEnabled]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [messages, busy]);

  function releaseMic() {
    if (limit.current) clearTimeout(limit.current);
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    ctx.current?.close().catch(() => {});
    ctx.current = null;
    setAnalyser(null);
  }

  function stopAudio() {
    audio.current?.pause();
    audio.current = null;
    if (audioUrl.current) URL.revokeObjectURL(audioUrl.current);
    audioUrl.current = null;
    setPlaying(null);
  }

  async function speak(id: number, text: string) {
    if (playing === id) return stopAudio();
    stopAudio();
    setLoadingVoice(id);
    try {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: text.slice(0, 1200) }),
      });
      if (!res.ok) return;
      const url = URL.createObjectURL(await res.blob());
      const el = new Audio(url);
      audio.current = el;
      audioUrl.current = url;
      el.onended = stopAudio;
      setPlaying(id);
      await el.play().catch(stopAudio);
    } finally {
      setLoadingVoice(null);
    }
  }

  function toggleAutoSpeak() {
    const next = !autoSpeak;
    setAutoSpeak(next);
    autoSpeakRef.current = next;
    if (!next) stopAudio();
    try {
      window.localStorage.setItem(AUTO_SPEAK_KEY, next ? "on" : "off");
    } catch {
      // Private mode: the switch still works for this visit.
    }
  }

  const history = () =>
    messages.filter((m) => !m.error).map((m) => ({ role: m.role, text: m.text })).slice(-6);

  async function send(body: FormData | string) {
    setBusy(true);
    try {
      const res =
        typeof body === "string"
          ? await fetch("/api/coach", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ studentId, skillId, question: body, history: history() }),
            })
          : await fetch("/api/coach", { method: "POST", body });
      const data = await res.json().catch(() => ({}));
      if (typeof body !== "string" && data.question) {
        add({ role: "student", text: data.question });
      }
      if (!res.ok) {
        add({ role: "coach", text: data.error ?? "Something went wrong. Try again.", error: true });
        return;
      }
      const id = add({ role: "coach", text: data.reply, spoken: data.spoken, explanation: data.explanation });
      if (autoSpeakRef.current && voiceEnabled && data.spoken) void speak(id, data.spoken);
    } catch {
      add({ role: "coach", text: "Couldn't reach the coach. Try again.", error: true });
    } finally {
      setBusy(false);
    }
  }

  function submitText(e: React.FormEvent) {
    e.preventDefault();
    const q = draft.trim();
    if (!q || busy) return;
    add({ role: "student", text: q });
    setDraft("");
    void send(q);
  }

  async function startRec() {
    if (recording || busy) return;
    wantStop.current = false;
    stopAudio();
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      add({ role: "coach", text: "Allow the microphone, or type your question.", error: true });
      return;
    }
    if (wantStop.current) return releaseMic();
    try {
      const c = new AudioContext();
      const node = c.createAnalyser();
      node.fftSize = 64;
      c.createMediaStreamSource(stream.current).connect(node);
      ctx.current = c;
      setAnalyser(node);
    } catch {
      // Level bars are optional.
    }
    const mimeType = MIME_TYPES.find((t) => MediaRecorder.isTypeSupported(t));
    const rec = new MediaRecorder(stream.current, mimeType ? { mimeType } : undefined);
    chunks.current = [];
    rec.ondataavailable = (e) => e.data.size > 0 && chunks.current.push(e.data);
    rec.onstop = () => finishRec(rec.mimeType || mimeType || "audio/webm");
    recorder.current = rec;
    rec.start();
    startedAt.current = Date.now();
    setRecording(true);
    limit.current = setTimeout(stopRec, VOICE_MAX_SECONDS * 1000);
  }

  function stopRec() {
    wantStop.current = true;
    if (recorder.current?.state === "recording") recorder.current.stop();
  }

  function finishRec(mimeType: string) {
    setRecording(false);
    releaseMic();
    recorder.current = null;
    if (Date.now() - startedAt.current < MIN_MS) {
      add({ role: "coach", text: "Hold the mic the whole time you talk.", error: true });
      return;
    }
    const form = new FormData();
    form.append("audio", new Blob(chunks.current, { type: mimeType }));
    form.append("studentId", studentId);
    form.append("skillId", skillId);
    form.append("history", JSON.stringify(history()));
    chunks.current = [];
    void send(form);
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex w-full items-center justify-between rounded border border-rule bg-card px-4 py-3 text-left"
      >
        <span>
          <span className="block text-[16px] font-medium">Stuck? Ask the study coach</span>
          <span className="block text-[14px] text-ink-soft">
            {voiceEnabled ? "Type or talk. It gives a hint and finds the classmate who explains it best." : "It gives a hint and finds the classmate who explains it best."}
          </span>
        </span>
        <ArrowRight size={18} strokeWidth={1.5} className="shrink-0 text-ink-soft" aria-hidden />
      </button>
    );
  }

  return (
    <section className="rounded border border-rule bg-card" aria-label="Study coach">
      <header className="flex items-center justify-between border-b border-rule px-4 py-3">
        <p className="label">Study coach</p>
        <div className="flex items-center gap-4">
          {voiceEnabled && (
            <button
              type="button"
              role="switch"
              aria-checked={autoSpeak}
              onClick={toggleAutoSpeak}
              className="inline-flex min-h-9 items-center gap-2 text-[14px]"
            >
              {autoSpeak ? (
                <Volume2 size={16} strokeWidth={1.5} aria-hidden />
              ) : (
                <VolumeX size={16} strokeWidth={1.5} className="text-ink-soft" aria-hidden />
              )}
              <span className={autoSpeak ? "" : "text-ink-soft"}>Read replies aloud</span>
              <span
                aria-hidden
                className={`relative h-5 w-9 shrink-0 rounded-full transition-colors duration-150 ${
                  autoSpeak ? "bg-board" : "bg-rule"
                }`}
              >
                <span
                  className={`absolute top-0.5 size-4 rounded-full bg-card shadow-sm transition-[left] duration-150 ${
                    autoSpeak ? "left-[18px]" : "left-0.5"
                  }`}
                />
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              stopAudio();
              setOpen(false);
            }}
            className="text-[14px] text-ink-soft underline underline-offset-4"
          >
            Close
          </button>
        </div>
      </header>

      <div className="flex max-h-[360px] flex-col gap-3 overflow-y-auto px-4 py-4" aria-live="polite">
        {messages.length === 0 && (
          <p className="text-[15px] text-ink-soft">
            Ask what&apos;s confusing you. The coach won&apos;t give quiz answers, but it will point you to the right
            classmate.
          </p>
        )}
        {messages.map((m) =>
          m.role === "student" ? (
            <p key={m.id} className="ml-8 self-end rounded bg-paper px-3 py-2 text-[15px]">
              {m.text}
            </p>
          ) : (
            <div key={m.id} className="mr-6">
              <p className={`text-[15px] leading-relaxed ${m.error ? "text-redpen" : ""}`}>
                <MathText text={m.text} />
              </p>
              {!m.error && (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {m.explanation && (
                    <button
                      type="button"
                      onClick={() => onOpenExplanation(m.explanation!.id)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-sm bg-board px-3 text-[14px] font-medium text-chalk"
                    >
                      Read {m.explanation.authorName}&apos;s explanation
                      <ArrowRight size={16} strokeWidth={1.5} aria-hidden />
                    </button>
                  )}
                  {voiceEnabled && m.spoken && (
                    <button
                      type="button"
                      onClick={() => speak(m.id, m.spoken!)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-sm border border-rule px-3 text-[14px]"
                    >
                      {loadingVoice === m.id ? (
                        <Loader2 size={16} strokeWidth={1.5} className="animate-spin" aria-hidden />
                      ) : playing === m.id ? (
                        <Square size={14} strokeWidth={1.5} aria-hidden />
                      ) : (
                        <Volume2 size={16} strokeWidth={1.5} aria-hidden />
                      )}
                      {playing === m.id ? "Stop" : "Listen"}
                    </button>
                  )}
                </div>
              )}
            </div>
          ),
        )}
        {busy && (
          <p className="flex items-center gap-2 text-[14px] text-ink-soft">
            <Loader2 size={16} strokeWidth={1.5} className="animate-spin" aria-hidden />
            Thinking…
          </p>
        )}
        <div ref={endRef} />
      </div>

      <form onSubmit={submitText} className="flex items-center gap-2 border-t border-rule p-3">
        {micOk && (
          <button
            type="button"
            disabled={busy}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              void startRec();
            }}
            onPointerUp={stopRec}
            onPointerCancel={stopRec}
            onContextMenu={(e) => e.preventDefault()}
            className={`flex h-11 shrink-0 touch-none select-none items-center justify-center gap-2 rounded-sm px-3 text-chalk disabled:opacity-60 ${
              recording ? "bg-redpen" : "bg-board"
            }`}
            aria-label={recording ? "Recording. Release to send." : "Hold to ask out loud"}
          >
            {recording ? <AudioBars analyser={analyser} /> : <Mic size={20} strokeWidth={1.5} aria-hidden />}
          </button>
        )}
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={500}
          placeholder={recording ? "Listening… release to send" : micOk ? "Type, or hold the mic" : "Type your question"}
          className="h-11 min-w-0 flex-1 rounded-sm border border-rule bg-paper px-3 text-[16px] outline-none focus:border-ink"
          disabled={busy || recording}
        />
        <button
          type="submit"
          disabled={busy || !draft.trim()}
          className="flex size-11 shrink-0 items-center justify-center rounded-sm bg-board text-chalk disabled:opacity-40"
          aria-label="Send"
        >
          <Send size={18} strokeWidth={1.5} aria-hidden />
        </button>
      </form>
      {voiceEnabled && (
        <p className="px-4 pb-3 text-right text-[12px] text-ink-soft">Voice by ElevenLabs · recordings are never saved</p>
      )}
    </section>
  );
}
