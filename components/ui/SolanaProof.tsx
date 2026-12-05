import { ExternalLink, ShieldCheck } from "lucide-react";

// "Verified on Solana": links to the Mentor certificate memo on the public devnet Explorer.

export function SolanaProof({ url, onBoard = false }: { url: string; onBoard?: boolean }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      title="A public record that this student earned Mentor. No names on-chain."
      className={`inline-flex min-h-9 items-center gap-1.5 text-[14px] font-medium underline-offset-4 hover:underline ${
        onBoard ? "text-chalk" : "text-board"
      }`}
    >
      <ShieldCheck size={16} strokeWidth={1.75} aria-hidden />
      Mentor certificate verified on Solana
      <ExternalLink size={14} strokeWidth={1.75} aria-hidden />
    </a>
  );
}
