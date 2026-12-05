import { BadgeCheck, ExternalLink } from "lucide-react";

// "Verified on Solana": links to the Mentor certificate memo on the public devnet Explorer.
// A clear badge (not a small link) so judges notice it; one shine sweep when it appears.

export function SolanaProof({ url, onBoard = false }: { url: string; onBoard?: boolean }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      title="Open the public record on Solana Explorer. No names are stored on-chain."
      className={`shine pop-in group flex items-center gap-3 rounded-[6px] border p-3 transition-colors duration-150 ${
        onBoard
          ? "border-chalk/40 bg-chalk/10 text-chalk hover:border-chalk/70"
          : "border-board/30 bg-card text-ink shadow-sm hover:border-board"
      }`}
    >
      {/* Solana's purple-to-green, as a thin marker for the chain. */}
      <span
        aria-hidden
        className="flex size-9 shrink-0 items-center justify-center rounded-full text-white"
        style={{ background: "linear-gradient(135deg, #9945FF, #14F195)" }}
      >
        <BadgeCheck size={20} strokeWidth={2} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold leading-tight">Verified on Solana</span>
        <span className={`block text-[13px] leading-snug ${onBoard ? "text-chalk/75" : "text-ink-soft"}`}>
          Mentor certificate · public record, no names
        </span>
      </span>
      <span
        className={`inline-flex shrink-0 items-center gap-1 text-[13px] font-medium underline-offset-4 group-hover:underline ${
          onBoard ? "text-chalk" : "text-board"
        }`}
      >
        View
        <ExternalLink size={14} strokeWidth={1.75} aria-hidden />
      </span>
    </a>
  );
}
