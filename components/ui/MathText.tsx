import katex from "katex";
import "katex/dist/katex.min.css";
import { wrapBareLatex } from "@/lib/mathText";

// Renders text that may contain LaTeX in \( ... \) (inline) or \[ ... \] (display).
// Plain text and "$" (money) are left alone. Works in server and client components.

const MATH = /\\\(([\s\S]+?)\\\)|\\\[([\s\S]+?)\\\]/g;

export function MathText({ text: raw, className }: { text: string; className?: string }) {
  // The AI sometimes forgets the \( \) markers ("4\times6"); wrap those first.
  const text = wrapBareLatex(raw);
  const parts: React.ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(MATH)) {
    const start = m.index ?? 0;
    if (start > last) parts.push(text.slice(last, start));
    const display = m[2] !== undefined;
    const html = katex.renderToString((m[1] ?? m[2]).trim(), {
      displayMode: display,
      throwOnError: false,
      output: "htmlAndMathml",
    });
    parts.push(<span key={start} dangerouslySetInnerHTML={{ __html: html }} />);
    last = start + m[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <span className={className}>{parts}</span>;
}
