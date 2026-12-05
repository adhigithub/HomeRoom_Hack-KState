"use client";

import { useEffect, useState } from "react";
import { ArrowDown } from "lucide-react";
import type { StudentResult } from "@/lib/results";

// "Every student, before → after": one row per student who took both quizzes.
// The filled dot slides from the pre-quiz score to the post-quiz score when the page opens
// (and glides to new values on live refresh). Dashed line: class average after.
// The Students table below is the table view of the same numbers.

const BEFORE = "#7d838c"; // neutral grey, hollow dot
const AFTER = "#1e3a32"; // board green, filled dot
const TICKS = [0, 25, 50, 75, 100];

type Row = StudentResult & { prePct: number; postPct: number; changePts: number };

export function GrowthChart({
  students,
  classPre,
  classPost,
}: {
  students: StudentResult[];
  classPre: number | null;
  classPost: number | null;
}) {
  const [go, setGo] = useState(false);
  const [hover, setHover] = useState<string | null>(null);

  useEffect(() => {
    // Two frames so the starting positions paint before the slide begins.
    let id = requestAnimationFrame(() => (id = requestAnimationFrame(() => setGo(true))));
    return () => cancelAnimationFrame(id);
  }, []);

  const rows = students
    .filter((s): s is Row => s.prePct !== null && s.postPct !== null && s.changePts !== null)
    .sort((a, b) => b.changePts - a.changePts || a.name.localeCompare(b.name));
  const waiting = students.length - rows.length;

  if (rows.length === 0) {
    return (
      <section className="mt-10">
        <h2 className="label">Every student, before → after</h2>
        <p className="mt-3 text-[15px] text-ink-soft">
          The chart appears once students finish both quizzes.
        </p>
      </section>
    );
  }

  const improved = rows.filter((r) => r.changePts > 0).length;
  const top = rows[0];
  const avgGain = Math.round(rows.reduce((n, r) => n + r.changePts, 0) / rows.length);

  return (
    <section className="mt-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="label">Every student, before → after</h2>
          <p className="mt-1 text-[16px]">
            <span className="font-medium">
              {improved} of {rows.length}
            </span>{" "}
            students improved, by <span className="font-mono">{avgGain >= 0 ? "+" : ""}{avgGain}</span> points on average.
            {top.changePts > 0 && (
              <>
                {" "}Biggest jump: <span className="font-medium">{top.name}</span>{" "}
                <span className="font-mono">(+{top.changePts})</span>.
              </>
            )}
          </p>
        </div>
        {/* Legend: shape + colour, never colour alone. */}
        <ul className="flex flex-wrap items-center gap-4 text-[13px] text-ink-soft" aria-label="Legend">
          <li className="flex items-center gap-1.5">
            <span className="size-3 rounded-full border-2 bg-card" style={{ borderColor: BEFORE }} aria-hidden />
            Before (pre-quiz)
          </li>
          <li className="flex items-center gap-1.5">
            <span className="size-3 rounded-full" style={{ background: AFTER }} aria-hidden />
            After (post-quiz)
          </li>
          {classPost !== null && (
            <li className="flex items-center gap-1.5">
              <span className="h-3 border-l-2 border-dashed border-pencil" aria-hidden />
              Class average after
            </li>
          )}
        </ul>
      </div>

      <div className="mt-4 rounded-[6px] border border-rule bg-card px-5 pb-4 pt-3">
        <div className="grid grid-cols-[minmax(90px,150px)_1fr_64px] gap-x-4">
          {/* Axis labels */}
          <span />
          <div className="relative h-5 text-[12px] text-ink-soft">
            {TICKS.map((t) => (
              <span key={t} className="absolute -translate-x-1/2 font-mono" style={{ left: `${t}%` }}>
                {t}%
              </span>
            ))}
          </div>
          <span className="text-right text-[12px] text-ink-soft">Change</span>

          {/* Recessive grid + class-average line, behind every row */}
          <div className="pointer-events-none relative" style={{ gridColumn: 2, gridRow: `2 / span ${rows.length}` }} aria-hidden>
            {TICKS.map((t) => (
              <span key={t} className="absolute inset-y-0 w-px bg-rule/70" style={{ left: `${t}%` }} />
            ))}
            {classPost !== null && (
              <span
                className="absolute inset-y-0 border-l-2 border-dashed border-pencil transition-[left] duration-700"
                style={{ left: `${classPost}%` }}
              />
            )}
          </div>

          {rows.map((r, i) => {
            const cur = go ? r.postPct : r.prePct;
            const delay = `${150 + i * 70}ms`;
            const down = r.changePts < 0;
            const on = hover === r.id;
            return (
              <div
                key={r.id}
                className="contents"
                onMouseEnter={() => setHover(r.id)}
                onMouseLeave={() => setHover((h) => (h === r.id ? null : h))}
              >
                <p
                  className={`flex h-9 items-center truncate text-[14px] ${on ? "font-medium" : ""}`}
                  style={{ gridColumn: 1, gridRow: i + 2 }}
                >
                  {r.name}
                  {r.isAI && <span className="ml-1.5 text-[11px] uppercase tracking-[0.08em] text-ink-soft">AI</span>}
                </p>

                <div
                  tabIndex={0}
                  onFocus={() => setHover(r.id)}
                  onBlur={() => setHover(null)}
                  aria-label={`${r.name}: ${r.prePct}% before, ${r.postPct}% after, ${r.changePts >= 0 ? "+" : ""}${r.changePts} points`}
                  className={`relative h-9 rounded-sm outline-offset-2 ${on ? "bg-paper/80" : ""}`}
                  style={{ gridColumn: 2, gridRow: i + 2 }}
                >
                  {/* Connector grows from before to after */}
                  <span
                    className="absolute top-1/2 h-[2px] -translate-y-1/2 transition-all duration-[900ms] ease-out motion-reduce:transition-none"
                    style={{
                      left: `${Math.min(r.prePct, cur)}%`,
                      width: `${Math.abs(cur - r.prePct)}%`,
                      background: down ? "var(--color-redpen)" : AFTER,
                      opacity: 0.45,
                      transitionDelay: delay,
                    }}
                    aria-hidden
                  />
                  <span
                    className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 bg-card"
                    style={{ left: `${r.prePct}%`, borderColor: BEFORE }}
                    aria-hidden
                  />
                  <span
                    className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-card transition-[left] duration-[900ms] ease-out motion-reduce:transition-none"
                    style={{ left: `${cur}%`, background: AFTER, transitionDelay: delay }}
                    aria-hidden
                  />

                  {on && (
                    <div
                      role="tooltip"
                      className="absolute bottom-full z-10 mb-1 w-max max-w-[260px] -translate-x-1/2 rounded-[6px] border border-rule bg-card px-3 py-2 text-[13px] shadow-md"
                      style={{ left: `${Math.min(85, Math.max(15, r.postPct))}%` }}
                    >
                      <p className="font-medium">{r.name}</p>
                      <p className="font-mono">
                        {r.prePct}% → {r.postPct}% ({r.changePts >= 0 ? "+" : ""}
                        {r.changePts})
                      </p>
                      <p className="text-ink-soft">
                        Taught {r.explained} · learned {r.learned}
                        {r.helped > 0 && ` · helped ${r.helped} classmate${r.helped === 1 ? "" : "s"} beat the average`}
                      </p>
                    </div>
                  )}
                </div>

                <p
                  className={`flex h-9 items-center justify-end gap-0.5 font-mono text-[14px] transition-opacity duration-500 ${
                    go ? "opacity-100" : "opacity-0"
                  } ${down ? "text-redpen" : ""}`}
                  style={{ gridColumn: 3, gridRow: i + 2, transitionDelay: `${900 + i * 70}ms` }}
                >
                  {down && <ArrowDown size={13} strokeWidth={2} aria-hidden />}
                  {r.changePts > 0 ? "+" : ""}
                  {r.changePts}
                </p>
              </div>
            );
          })}
        </div>

        <p className="mt-3 text-[13px] text-ink-soft">
          Sorted by biggest gain. Hover a row for details.
          {classPre !== null && classPost !== null && ` Class average: ${classPre}% → ${classPost}%.`}
          {waiting > 0 && ` ${waiting} student${waiting === 1 ? " hasn't" : "s haven't"} finished both quizzes yet.`}
        </p>
      </div>
    </section>
  );
}
