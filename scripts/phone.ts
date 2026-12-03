/*
 * Opens the site on your phone from anywhere, through a free Cloudflare link.
 *
 * Starts the dev server (like `npm run dev`) and a Cloudflare quick tunnel to
 * it, then prints a link such as https://some-words.trycloudflare.com/?key=…
 * The link is new each run and only works while this keeps running (and the
 * laptop stays awake). The key in the link locks the site to you: see
 * src/proxy.ts. Saves on the review pages go straight into the files on the
 * laptop, as with `npm run dev`.
 *
 * Needs cloudflared once: `winget install --id Cloudflare.cloudflared`
 * (then open a new terminal). No Cloudflare account or login needed.
 *
 * Usage: npm run phone      (Ctrl+C stops both)
 */

import { spawn, type ChildProcess } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { join } from "node:path";

const PORT = 3000;
const key = randomBytes(12).toString("base64url");
const children: ChildProcess[] = [];

function stop(code = 0) {
  for (const c of children) if (!c.killed) c.kill();
  process.exit(code);
}
process.on("SIGINT", () => stop());
process.on("SIGTERM", () => stop());

/** cloudflared on PATH, or where the Windows installer puts it (PATH only updates in new terminals). */
function cloudflaredPath(): string {
  const candidates = ["C:\\Program Files (x86)\\cloudflared\\cloudflared.exe", "C:\\Program Files\\cloudflared\\cloudflared.exe"];
  return candidates.find((p) => existsSync(p)) ?? "cloudflared";
}

async function waitForSite() {
  for (let i = 0; i < 240; i++) {
    try {
      await fetch(`http://localhost:${PORT}/`);
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 500));
    }
  }
  throw new Error("The site didn't start within 2 minutes.");
}

const running = await fetch(`http://localhost:${PORT}/`).then(() => true, () => false);
if (running) {
  console.error(`\nSomething already runs on port ${PORT} (probably npm run dev). Close it, then run npm run phone again.\n`);
  process.exit(1);
}

// 1. The site, with the key that locks the phone link.
const next = spawn(process.execPath, [join("node_modules", "next", "dist", "bin", "next"), "dev", "--port", String(PORT)], {
  env: { ...process.env, PHONE_KEY: key },
  stdio: "inherit",
});
children.push(next);
next.on("exit", (code) => stop(code ?? 0));

await waitForSite();

// 2. The Cloudflare link to it.
const tunnel = spawn(cloudflaredPath(), ["tunnel", "--no-autoupdate", "--url", `http://localhost:${PORT}`], { stdio: ["ignore", "pipe", "pipe"] });
children.push(tunnel);
tunnel.on("error", () => {
  console.error("\ncloudflared isn't installed. Run this once, then open a new terminal and try again:\n  winget install --id Cloudflare.cloudflared\n");
  stop(1);
});
tunnel.on("exit", (code) => {
  console.error(`\nThe Cloudflare link stopped (code ${code}). Run npm run phone again.`);
  stop(1);
});

let shown = false;
const watch = (chunk: Buffer) => {
  const url = chunk.toString().match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/)?.[0];
  if (!url || shown) return;
  shown = true;
  console.log(`\n==============================================================\n Open this on your phone (keep this window running):\n\n   ${url}/?key=${key}\n\n Guess review pages: ${url}/guess/review?key=${key}\n==============================================================\n`);
};
tunnel.stdout?.on("data", watch);
tunnel.stderr?.on("data", watch);
