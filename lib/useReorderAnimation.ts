"use client";

import { useLayoutEffect, useRef } from "react";

// Slides list items to their new positions when the order changes (FLIP technique).
// 150 ms ease-out, state changes only (§15.7). Respects prefers-reduced-motion.
// Usage: const ref = useReorderAnimation(ids); <div ref={ref}> children with data-flip-id </div>

export function useReorderAnimation<T extends HTMLElement>(ids: string[]) {
  const ref = useRef<T>(null);
  const last = useRef(new Map<string, number>());
  const orderKey = ids.join(",");

  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const next = new Map<string, number>();
    // Positions relative to the list, so scrolling between updates doesn't matter.
    const rootTop = root.getBoundingClientRect().top;
    root.querySelectorAll<HTMLElement>("[data-flip-id]").forEach((el) => {
      const id = el.dataset.flipId!;
      const top = el.getBoundingClientRect().top - rootTop;
      next.set(id, top);
      const before = last.current.get(id);
      if (reduce || before === undefined || before === top) return;
      el.animate([{ transform: `translateY(${before - top}px)` }, { transform: "translateY(0)" }], {
        duration: 150,
        easing: "ease-out",
      });
    });
    last.current = next;
  }, [orderKey]);

  return ref;
}
