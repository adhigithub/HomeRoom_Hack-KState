"use client";

import { useSyncExternalStore } from "react";

// False during server render and hydration, true after. Lets pages that read
// localStorage avoid flashing the wrong state.
export function useHydrated() {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}
