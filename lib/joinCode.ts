import { JOIN_CODE_ALPHABET, JOIN_CODE_LENGTH } from "./config";

// Works on the server and in the browser (Web Crypto).
export function generateJoinCode(): string {
  const values = crypto.getRandomValues(new Uint32Array(JOIN_CODE_LENGTH));
  let code = "";
  for (const v of values) code += JOIN_CODE_ALPHABET[v % JOIN_CODE_ALPHABET.length];
  return code;
}

// Accepts what a student types: trims, uppercases, drops spaces and dashes.
export function normalizeJoinCode(input: string): string {
  return input.toUpperCase().replace(/[\s-]/g, "");
}
