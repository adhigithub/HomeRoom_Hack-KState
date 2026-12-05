// One-time setup for the Mentor certificate (lib/solana.ts), on Solana devnet (no real money).
// Creates the app's devnet wallet if .env.local has none, prints its public address, and asks the
// devnet faucet for free test SOL. The secret key is written to .env.local only, never printed.
//   npm run solana:setup            (add --memo to also write a test memo)
import { generateKeyPairSync } from "node:crypto";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { createKeyPairSignerFromBytes, createSolanaRpc, lamports } from "@solana/kit";

const ENV = ".env.local";
const RPC_URL = "https://api.devnet.solana.com";
const LAMPORTS_PER_SOL = 1_000_000_000n;

function readSecret() {
  if (!existsSync(ENV)) return null;
  const line = readFileSync(ENV, "utf8").split(/\r?\n/).find((l) => l.startsWith("SOLANA_SECRET_KEY="));
  return line ? line.slice("SOLANA_SECRET_KEY=".length).trim() : null;
}

function newSecret() {
  // Ed25519: Solana's 64-byte secret = 32-byte seed + 32-byte public key.
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  const seed = privateKey.export({ format: "der", type: "pkcs8" }).subarray(-32);
  const pub = publicKey.export({ format: "der", type: "spki" }).subarray(-32);
  return JSON.stringify([...seed, ...pub]);
}

let secret = readSecret();
if (!secret) {
  secret = newSecret();
  appendFileSync(ENV, `\n# Solana devnet wallet for Mentor certificates (test network, keep private)\nSOLANA_SECRET_KEY=${secret}\n`);
  console.log(`Created a devnet wallet and saved its key to ${ENV}.`);
}

const signer = await createKeyPairSignerFromBytes(new Uint8Array(JSON.parse(secret)));
const rpc = createSolanaRpc(RPC_URL);
console.log(`Wallet address: ${signer.address}`);

const balance = async () => (await rpc.getBalance(signer.address).send()).value;
let bal = await balance();
console.log(`Balance: ${Number(bal) / 1e9} SOL (devnet)`);

if (bal < LAMPORTS_PER_SOL / 10n) {
  try {
    await rpc.requestAirdrop(signer.address, lamports(LAMPORTS_PER_SOL)).send();
    for (let i = 0; i < 30 && bal < LAMPORTS_PER_SOL / 10n; i++) {
      await new Promise((r) => setTimeout(r, 1000));
      bal = await balance();
    }
    console.log(`Airdrop done. Balance: ${Number(bal) / 1e9} SOL`);
  } catch (err) {
    console.log(`Airdrop refused (${err?.message ?? err}).`);
    console.log(`Fund it by hand: open https://faucet.solana.com, pick Devnet, paste ${signer.address}.`);
  }
}
console.log(`Explorer: https://explorer.solana.com/address/${signer.address}?cluster=devnet`);
