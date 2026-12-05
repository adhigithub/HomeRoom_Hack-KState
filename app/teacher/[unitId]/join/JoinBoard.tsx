"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Wordmark } from "@/components/ui/Wordmark";
import { POLL_INTERVAL_MS } from "@/lib/config";

type RosterEntry = { studentId: string; name: string; joinedAt: string };

const noopSubscribe = () => () => {};

// The QR points at the address this screen was opened from (the DigitalOcean URL in
// production). If that's localhost, the server passes phoneOrigin (the laptop's Wi-Fi IP).
function useOrigin() {
  return useSyncExternalStore(noopSubscribe, () => window.location.origin, () => "");
}

function useRoster(unitId: string) {
  const [roster, setRoster] = useState<RosterEntry[]>([]);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    let stopped = false;
    async function load() {
      try {
        const res = await fetch(`/api/units/${unitId}/roster`, { cache: "no-store" });
        if (!res.ok) throw new Error(String(res.status));
        const data = (await res.json()) as RosterEntry[];
        if (!stopped) {
          setRoster(data);
          setOffline(false);
        }
      } catch {
        if (!stopped) setOffline(true); // keep showing the last list
      }
    }
    load();
    const timer = setInterval(load, POLL_INTERVAL_MS);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [unitId]);

  return { roster, offline };
}

export function JoinBoard({
  unitId,
  topic,
  joinCode,
  phoneOrigin,
  controls,
}: {
  unitId: string;
  topic: string;
  joinCode: string;
  /** Address phones should use, when the page itself was opened from localhost. */
  phoneOrigin?: string | null;
  /** Extra buttons for the top-right corner, e.g. Close when shown as a modal. */
  controls?: React.ReactNode;
}) {
  const pageOrigin = useOrigin();
  // Keep the page's own protocol, so "npm run dev:https" puts https:// in the QR code.
  const origin = pageOrigin
    ? phoneOrigin
      ? phoneOrigin.replace(/^https?:/, pageOrigin.startsWith("https:") ? "https:" : "http:")
      : pageOrigin
    : "";
  const { roster, offline } = useRoster(unitId);

  const joinUrl = `${origin}/join?code=${joinCode}`;
  const displayUrl = `${origin.replace(/^https?:\/\//, "")}/join`;
  const isLocalhost = /\/\/(localhost|127\.0\.0\.1)(:|$)/.test(origin);

  return (
    <div className="mx-auto flex w-full max-w-[1400px] flex-1 flex-col px-12 py-10">
      <header className="flex items-center justify-between gap-6 border-b border-chalk/20 pb-4">
        <Wordmark className="text-[28px]" />
        <div className="flex items-center gap-6">
          <span className="text-[20px] text-chalk/80">{topic}</span>
          {controls}
        </div>
      </header>

      <section className="mt-12 grid grid-cols-[1fr_auto] items-center gap-16">
        <div>
          <p className="text-[15px] uppercase tracking-[0.08em] text-chalk/70">
            Join at {displayUrl || "…"}
          </p>
          <p
            className="mt-4 font-mono text-[144px] font-medium leading-none tracking-[0.12em]"
            aria-label={`Join code ${joinCode.split("").join(" ")}`}
          >
            {joinCode.split("").map((ch, i) => (
              <span key={i} aria-hidden className="letter-drop" style={{ animationDelay: `${250 + i * 90}ms` }}>
                {ch}
              </span>
            ))}
          </p>
          <p className="mt-6 text-[20px] text-chalk/80">
            Scan the code or type it in. No account needed.
          </p>
          {isLocalhost && (
            <p className="mt-4 max-w-[60ch] text-[15px] text-chalk/70">
              Phones can&apos;t open localhost. Open this page from your network
              address (the &quot;Network&quot; line in the terminal) so the QR code works.
            </p>
          )}
        </div>

        <div className="pop-in rounded bg-card p-5" style={{ animationDelay: "600ms" }}>
          {origin ? (
            <QRCodeSVG value={joinUrl} size={280} fgColor="#1C1F23" bgColor="#FFFFFF" />
          ) : (
            <div className="size-[280px]" />
          )}
        </div>
      </section>

      <section className="mt-14 flex-1">
        <div className="flex items-baseline justify-between border-b border-chalk/20 pb-3">
          <p className="text-[15px] uppercase tracking-[0.08em] text-chalk/70">Joined</p>
          <p className="font-mono text-[20px]">
            {roster.length} {roster.length === 1 ? "student" : "students"}
          </p>
        </div>

        {roster.length === 0 ? (
          <p className="mt-8 text-[24px] text-chalk/70">
            No one yet. Names appear here as students join.
          </p>
        ) : (
          <ul className="mt-6 grid grid-cols-4 gap-x-8 gap-y-4">
            {roster.map((s) => (
              <li key={s.studentId} className="name-pop truncate px-1 text-[28px]">
                {s.name}
              </li>
            ))}
          </ul>
        )}

        {offline && (
          <p className="mt-6 text-[15px] text-chalk/70">
            Lost connection. Retrying every few seconds.
          </p>
        )}
      </section>
    </div>
  );
}
