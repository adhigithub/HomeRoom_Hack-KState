"use client";

import { useSyncExternalStore } from "react";

// Who this device joined as. No accounts: the phone remembers it in localStorage.
export type StudentSession = {
  studentId: string;
  unitId: string;
  name: string;
  joinCode: string;
};

const KEY = "homeroom.session";
const CHANGE_EVENT = "homeroom-session-change";

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

function parse(raw: string | null): StudentSession | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as StudentSession;
  } catch {
    return null;
  }
}

export function useStudentSession(): StudentSession | null {
  const raw = useSyncExternalStore(
    subscribe,
    () => localStorage.getItem(KEY),
    () => null,
  );
  return parse(raw);
}

export function saveStudentSession(session: StudentSession) {
  localStorage.setItem(KEY, JSON.stringify(session));
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function clearStudentSession() {
  localStorage.removeItem(KEY);
  window.dispatchEvent(new Event(CHANGE_EVENT));
}
