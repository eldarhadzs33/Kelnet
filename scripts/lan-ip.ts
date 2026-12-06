/**
 * Prints this computer's local network address(es) and the .env lines needed so phones and tablets
 * on the same Wi-Fi can open SmartOrder and scan table QR codes.
 *
 *   npm run lan:ip
 */
import "dotenv/config";
import { networkInterfaces } from "node:os";

const port = process.env.PORT ?? "3000";

/** Virtual adapters (Docker, VPN, VM bridges) are never what a phone on Wi-Fi can reach. */
const VIRTUAL = /^(docker|br-|veth|virbr|vmnet|vboxnet|tun|tap|wg|tailscale|zt|lo)/i;

const candidates = Object.entries(networkInterfaces())
  .flatMap(([name, addrs]) => (addrs ?? []).map((a) => ({ name, ...a })))
  .filter((a) => a.family === "IPv4" && !a.internal && !VIRTUAL.test(a.name))
  .sort((a, b) => rank(a.address) - rank(b.address));

/** Prefer typical home/office ranges: 192.168.x.x, then 10.x.x.x, then 172.16–31.x.x. */
function rank(ip: string): number {
  if (ip.startsWith("192.168.")) return 0;
  if (ip.startsWith("10.")) return 1;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(ip)) return 2;
  return 3;
}

if (candidates.length === 0) {
  console.log("Nije pronađena adresa lokalne mreže. Provjerite da je računar spojen na Wi-Fi ili kabl.");
  process.exit(1);
}

const best = candidates[0]!;
const url = `http://${best.address}:${port}`;

console.log(`\nAdresa ovog računara u lokalnoj mreži: ${best.address} (${best.name})`);
if (candidates.length > 1) {
  console.log(
    `Druge adrese: ${candidates
      .slice(1)
      .map((c) => `${c.address} (${c.name})`)
      .join(", ")}`,
  );
}
console.log(`\nUpišite u .env pa ponovo pokrenite server (npm run dev ili npm run start):\n`);
console.log(`APP_BASE_URL="${url}"`);
console.log(`ALLOWED_DEV_ORIGINS="${best.address}"`);

const current = process.env.APP_BASE_URL;
if (current && current.replace(/\/+$/, "") === url) {
  console.log(`\n.env već koristi ${url}. QR kodovi vode na ovu adresu.`);
} else if (current) {
  console.log(`\nTrenutno u .env: APP_BASE_URL="${current}". QR kodovi vode tamo dok ga ne promijenite.`);
}
console.log(`\nNa telefonu otvorite ${url} (isti Wi-Fi). Ako se ne otvara, dozvolite port ${port} u firewallu.\n`);
