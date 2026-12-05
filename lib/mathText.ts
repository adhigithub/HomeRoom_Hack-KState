// Repairs AI text where LaTeX was written without its \( \) markers, e.g. "4\times6" or
// "calls for \frac{3}{4} cup". Wraps each run of math-looking tokens that contains a LaTeX
// command, and leaves text already inside \( \) or \[ \] alone. Pure, so it's unit-tested.

const DELIMITED = /\\\([\s\S]+?\\\)|\\\[[\s\S]+?\\\]/g;

// A math token: a LaTeX command, a number, a lone letter (x, but not words), an operator or
// bracket, or a space between them.
const TOKEN = String.raw`(?:\\[a-zA-Z]+|\d+(?:\.\d+)?|(?<![A-Za-z])[A-Za-z](?![A-Za-z])|[{}()\[\]^_+\-=*/<>|]|[ \t])`;
const RUN = new RegExp(`(?:${TOKEN})+`, "g");
const COMMAND = /\\[a-zA-Z]+/;

function wrapRuns(plain: string): string {
  return plain.replace(RUN, (run) => {
    if (!COMMAND.test(run)) return run;
    const lead = run.match(/^\s*/)![0];
    const trail = run.match(/\s*$/)![0];
    const core = run.trim();
    return `${lead}\\(${core}\\)${trail}`;
  });
}

export function wrapBareLatex(text: string): string {
  if (!COMMAND.test(text)) return text;
  let out = "";
  let last = 0;
  for (const m of text.matchAll(DELIMITED)) {
    out += wrapRuns(text.slice(last, m.index)) + m[0];
    last = (m.index ?? 0) + m[0].length;
  }
  return out + wrapRuns(text.slice(last));
}
