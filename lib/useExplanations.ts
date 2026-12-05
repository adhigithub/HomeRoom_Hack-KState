"use client";

import { useCallback, useEffect, useState } from "react";
import type { Level } from "@/components/ui/LevelBadge";
import { POLL_INTERVAL_MS } from "./config";

export type ExplanationItem = {
  id: string;
  skillId: string;
  authorStudentId: string | null;
  authorName: string;
  authorIsTeacher: boolean;
  authorLevel: Level | null;
  text: string;
  source: "typed" | "voice";
  status: "pending" | "live" | "flagged" | "hidden";
  checkStatus: "ok" | "possible_error";
  checkReason: string | null;
  challengerOf: string | null;
  challengerOfAuthor: string | null;
  upvotes: number;
  readers: number;
  createdAt: string;
};

// Polls the explanation list for one skill. `query` is the rest of the query string
// (e.g. "studentId=..." or "viewer=teacher"). Returns a refresh() to call after posting.
export function useExplanations(skillId: string | null, query: string | null) {
  const [items, setItems] = useState<ExplanationItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  const refresh = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    if (!skillId || query === null) return;
    let stopped = false;
    async function load() {
      try {
        const res = await fetch(`/api/explanations?skillId=${skillId}&${query}`, {
          cache: "no-store",
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "Couldn't load explanations.");
        if (!stopped) {
          setItems(data as ExplanationItem[]);
          setError(null);
        }
      } catch (err) {
        if (!stopped) setError(err instanceof Error ? err.message : "Couldn't load explanations.");
      }
    }
    load();
    const timer = setInterval(load, POLL_INTERVAL_MS);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [skillId, query, tick]);

  return { items, error, refresh };
}
