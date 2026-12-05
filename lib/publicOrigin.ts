import "server-only";
import { networkInterfaces } from "node:os";
import { headers } from "next/headers";

// Where phones should be sent by the QR code.
// Phones can't open "localhost", so when the teacher opened the page that way we swap in
// NEXT_PUBLIC_APP_URL (if it's a real address) or this laptop's Wi-Fi/LAN IP + port.
// Returns null when the page's own address already works for phones.

const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;
const VIRTUAL_ADAPTER = /vethernet|wsl|hyper-v|virtualbox|vmware|docker|loopback|bluetooth|tailscale|zerotier/i;
const PREFERRED_ADAPTER = /wi-?fi|wlan|wireless|^en\d|^eth/i;

function lanIPv4(): string | null {
  const candidates: { name: string; address: string }[] = [];
  for (const [name, addrs] of Object.entries(networkInterfaces())) {
    if (VIRTUAL_ADAPTER.test(name)) continue;
    for (const a of addrs ?? []) {
      if (a.family === "IPv4" && !a.internal && !a.address.startsWith("169.254.")) {
        candidates.push({ name, address: a.address });
      }
    }
  }
  candidates.sort((a, b) => Number(PREFERRED_ADAPTER.test(b.name)) - Number(PREFERRED_ADAPTER.test(a.name)));
  return candidates[0]?.address ?? null;
}

export async function getPhoneOrigin(): Promise<string | null> {
  const host = (await headers()).get("host") ?? "";
  if (!LOCAL_HOST.test(host)) return null; // already a real address (LAN IP or deployed URL)

  const configured = process.env.NEXT_PUBLIC_APP_URL;
  if (configured && !/\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(configured)) {
    return configured.replace(/\/$/, "");
  }

  const ip = lanIPv4();
  if (!ip) return null;
  const port = host.split(":")[1];
  return `http://${ip}${port ? `:${port}` : ""}`;
}
