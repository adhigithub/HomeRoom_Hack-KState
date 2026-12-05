"use client";

import { useEffect, useRef } from "react";

// Level bars driven by real audio (a mic while recording, the voice while Listen plays).
// Not decoration: if nothing is heard, the bars stay low. Updated with refs + rAF, so it
// never re-renders React. Stays still for prefers-reduced-motion.

const BARS = 5;

export function AudioBars({
  analyser,
  className = "bg-chalk",
  height = 20,
}: {
  analyser: AnalyserNode | null;
  className?: string;
  height?: number;
}) {
  const bars = useRef<(HTMLSpanElement | null)[]>([]);

  useEffect(() => {
    if (!analyser) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const data = new Uint8Array(analyser.frequencyBinCount);
    // Voice lives in the low bins; spread the bars across the first ~60% of them.
    const usable = Math.max(BARS, Math.floor(data.length * 0.6));
    const band = Math.floor(usable / BARS);
    let frame = 0;
    const tick = () => {
      analyser.getByteFrequencyData(data);
      for (let i = 0; i < BARS; i++) {
        let sum = 0;
        for (let j = i * band; j < (i + 1) * band; j++) sum += data[j];
        const level = sum / band / 255; // 0..1
        const el = bars.current[i];
        if (el) el.style.transform = `scaleY(${Math.max(0.15, Math.min(1, level * 1.6))})`;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [analyser]);

  return (
    <span className="inline-flex items-center gap-[3px]" style={{ height }} aria-hidden>
      {Array.from({ length: BARS }, (_, i) => (
        <span
          key={i}
          ref={(el) => {
            bars.current[i] = el;
          }}
          className={`block w-[3px] origin-center rounded-full transition-transform duration-75 ${className}`}
          style={{ height, transform: "scaleY(0.15)" }}
        />
      ))}
    </span>
  );
}
