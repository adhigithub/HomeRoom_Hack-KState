import "server-only";
import { createHash } from "node:crypto";
import {
  appendTransactionMessageInstruction,
  createKeyPairSignerFromBytes,
  createSolanaRpc,
  createTransactionMessage,
  getBase64EncodedWireTransaction,
  getSignatureFromTransaction,
  pipe,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
} from "@solana/kit";
import { getAddMemoInstruction } from "@solana-program/memo";

// Mentor certificate on Solana devnet (test network, no real money).
// When a student reaches Mentor and picks the next mission, the app's own devnet wallet
// writes one short Memo transaction. No names go on-chain: only one-way hashed ids.
// Students never need a wallet. Failure never blocks the pick: it just has no certificate.

const RPC_URL = process.env.SOLANA_RPC_URL || "https://api.devnet.solana.com";
const CONFIRM_TIMEOUT_MS = 12_000;

export const explorerTxUrl = (signature: string) =>
  `https://explorer.solana.com/tx/${signature}?cluster=devnet`;

export function solanaEnabled(): boolean {
  return Boolean(process.env.SOLANA_SECRET_KEY);
}

// Short, salted, one-way: proves "the same student" across certificates without naming them.
const hashId = (kind: string, id: string) =>
  createHash("sha256").update(`homeroom:${kind}:${id}`).digest("hex").slice(0, 12);

export function mentorMemo(args: { unitId: string; studentId: string; missionTitle: string }): string {
  const title = args.missionTitle.replace(/\s+/g, " ").trim().slice(0, 90);
  return [
    "HomeRoom Mentor certificate",
    "Earned by helping classmates improve more than the class average",
    `Picked next mission: ${title}`,
    `unit ${hashId("unit", args.unitId)}`,
    `student ${hashId("student", args.studentId)}`,
  ].join(" | ");
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Writes the memo and waits for confirmation. Returns the signature, or null on any failure. */
export async function writeMemo(text: string): Promise<string | null> {
  const raw = process.env.SOLANA_SECRET_KEY;
  if (!raw) return null;
  try {
    const bytes = new Uint8Array(JSON.parse(raw) as number[]);
    const signer = await createKeyPairSignerFromBytes(bytes);
    const rpc = createSolanaRpc(RPC_URL);
    const { value: blockhash } = await rpc.getLatestBlockhash({ commitment: "confirmed" }).send();

    const message = pipe(
      createTransactionMessage({ version: 0 }),
      (m) => setTransactionMessageFeePayerSigner(signer, m),
      (m) => setTransactionMessageLifetimeUsingBlockhash(blockhash, m),
      (m) => appendTransactionMessageInstruction(getAddMemoInstruction({ memo: text }), m),
    );
    const signed = await signTransactionMessageWithSigners(message);
    const signature = getSignatureFromTransaction(signed);

    await rpc
      .sendTransaction(getBase64EncodedWireTransaction(signed), { encoding: "base64", preflightCommitment: "confirmed" })
      .send();

    // Poll over plain HTTP (no websocket needed on the server).
    const deadline = Date.now() + CONFIRM_TIMEOUT_MS;
    while (Date.now() < deadline) {
      const { value } = await rpc.getSignatureStatuses([signature]).send();
      const status = value[0];
      if (status?.err) throw new Error(`transaction failed: ${JSON.stringify(status.err)}`);
      if (status?.confirmationStatus === "confirmed" || status?.confirmationStatus === "finalized") {
        return signature;
      }
      await sleep(500);
    }
    throw new Error("not confirmed in time");
  } catch (err) {
    console.warn("[solana] memo not written:", err instanceof Error ? err.message : err);
    return null;
  }
}

export function recordMentorCertificate(args: { unitId: string; studentId: string; missionTitle: string }) {
  return writeMemo(mentorMemo(args));
}
