"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, RefreshCw, Sparkles } from "lucide-react";
import { MathText } from "@/components/ui/MathText";
import type { SummaryResponse } from "@/lib/resultsSummary";

// AI summary at the top of Results. dataKey is a hash of the page's numbers (from the server):
// when live refresh brings new numbers, the key changes and the summary is fetched again.
// The server decides whether to rewrite it (lib/resultsSummary.ts), at most once a minute.

const SECTIONS = [
  { key: "went_well", label: "What went well" },
  { key: "needs_attention", label: "Needs attention" },
  { key: "pbm", label: "PBM in action" },
  { key: "next_step", label: "Suggested next step" },
] as const;

export function AiSummary({ unitId, dataKey }: { unitId: string; dataKey: string }) {
  const [data, setData] = useState<SummaryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0); // bumped to fetch again once the server will rewrite it
  const retry = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(
    async (refresh = false) => {
      if (retry.current) clearTimeout(retry.current);
      setLoading(true);
      try {
        const res = await fetch(`/api/units/${unitId}/summary${refresh ? "?refresh=1" : ""}`, { cache: "no-store" });
        const out = (await res.json()) as SummaryResponse;
        setData(out);
        // Numbers changed within the last minute: ask again when the server will rewrite it.
        if (out.status === "ready" && !out.upToDate && out.retryInMs) {
          retry.current = setTimeout(() => setTick((t) => t + 1), out.retryInMs + 500);
        }
      } catch {
        setData({ status: "error", error: "Couldn't load the summary." });
      } finally {
        setLoading(false);
      }
    },
    [unitId],
  );

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch when the page's numbers change
    void load();
    return () => {
      if (retry.current) clearTimeout(retry.current);
    };
  }, [load, dataKey, tick]);

  if (data?.status === "empty") return null;

  const ready = data?.status === "ready" ? data : null;
  const time = ready ? new Date(ready.generatedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "";

  return (
    <section className="mt-8 overflow-hidden rounded-[6px] border border-rule border-l-4 border-l-board bg-card" aria-live="polite">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule px-5 py-3">
        <p className="label inline-flex items-center gap-1.5">
          <Sparkles size={14} strokeWidth={1.75} aria-hidden />
          AI summary
        </p>
        <div className="flex items-center gap-3 text-[13px] text-ink-soft">
          {ready && (
            <span>
              {loading ? "Updating…" : ready.upToDate ? `Updated ${time}` : `From ${time} · updating soon`}
            </span>
          )}
          <button
            type="button"
            onClick={() => load(true)}
            disabled={loading}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-sm border border-rule px-2.5 text-ink hover:border-ink-soft disabled:opacity-50"
          >
            {loading ? (
              <Loader2 size={14} strokeWidth={1.75} className="animate-spin" aria-hidden />
            ) : (
              <RefreshCw size={14} strokeWidth={1.75} aria-hidden />
            )}
            Refresh
          </button>
        </div>
      </div>

      {!ready && loading && (
        <div className="px-5 py-5" aria-label="Writing the summary">
          <p className="flex items-center gap-2 text-[15px] text-ink-soft">
            <Loader2 size={16} strokeWidth={1.5} className="animate-spin" aria-hidden />
            Reading the results and writing a summary…
          </p>
          <div className="mt-4 space-y-2.5" aria-hidden>
            {[92, 78, 85].map((w, i) => (
              <div key={i} className="h-3 animate-pulse rounded-sm bg-rule/70" style={{ width: `${w}%` }} />
            ))}
          </div>
        </div>
      )}

      {data?.status === "error" && !loading && (
        <p className="px-5 py-5 text-[15px] text-redpen">{data.error}</p>
      )}

      {ready && (
        <div key={ready.generatedAt} className={`px-5 py-5 transition-opacity duration-200 ${loading ? "opacity-60" : ""}`}>
          <p className="rise font-display text-[22px] font-semibold leading-snug">
            <MathText text={ready.summary.headline} />
          </p>
          <div className="mt-4 grid gap-x-8 gap-y-4 md:grid-cols-2">
            {SECTIONS.map((s, i) => (
              <div key={s.key} className="rise" style={{ animationDelay: `${150 + i * 100}ms` }}>
                <p className="label">{s.label}</p>
                <p className="mt-1 text-[15px] leading-relaxed">
                  <MathText text={ready.summary[s.key]} />
                </p>
              </div>
            ))}
          </div>
          <p className="mt-4 text-[12px] text-ink-soft">
            Written by AI from the numbers on this page. Check it before sharing with students or families.
          </p>
        </div>
      )}
    </section>
  );
}
