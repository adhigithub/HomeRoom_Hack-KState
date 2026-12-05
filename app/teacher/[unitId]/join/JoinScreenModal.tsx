"use client";

import { useEffect, useRef, useState } from "react";
import { Maximize, Minimize, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { JoinBoard } from "./JoinBoard";

const controlClass =
  "inline-flex min-h-11 items-center gap-2 rounded-sm border border-chalk/35 px-3 text-[15px] text-chalk hover:border-chalk/70";

// "Show join screen" button that opens the projector join board over the unit page.
// Native <dialog>: Esc closes it, focus stays inside while open.
export function JoinScreenModal({
  unitId,
  topic,
  joinCode,
  phoneOrigin,
}: {
  unitId: string;
  topic: string;
  joinCode: string;
  phoneOrigin?: string | null;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  function show() {
    setOpen(true);
    dialogRef.current?.showModal();
  }

  function close() {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    dialogRef.current?.close();
  }

  function toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else dialogRef.current?.requestFullscreen().catch(() => {});
  }

  return (
    <>
      <Button onClick={show}>Show join screen</Button>

      <dialog
        ref={dialogRef}
        onClose={() => setOpen(false)}
        aria-label={`Join screen for ${topic}`}
        className="join-dialog fixed inset-0 m-0 h-dvh max-h-none w-dvw max-w-none overflow-y-auto bg-board p-0 text-chalk backdrop:bg-ink/60"
      >
        {/* Only mounted while open, so the roster isn't polled in the background. */}
        {open && (
          <div className="flex min-h-full flex-col">
            <JoinBoard
              unitId={unitId}
              topic={topic}
              joinCode={joinCode}
              phoneOrigin={phoneOrigin}
              controls={
                <>
                  <button type="button" onClick={toggleFullscreen} className={controlClass}>
                    {fullscreen ? (
                      <Minimize size={18} strokeWidth={1.5} aria-hidden />
                    ) : (
                      <Maximize size={18} strokeWidth={1.5} aria-hidden />
                    )}
                    {fullscreen ? "Exit full screen" : "Full screen"}
                  </button>
                  <button type="button" onClick={close} className={controlClass}>
                    <X size={18} strokeWidth={1.5} aria-hidden />
                    Close
                  </button>
                </>
              }
            />
          </div>
        )}
      </dialog>
    </>
  );
}
