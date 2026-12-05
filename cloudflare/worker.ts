/*
 * The Cloudflare Worker: OpenNext's Next.js worker, plus the Guess library
 * loaded once when a copy of the Worker starts (not on a player's request,
 * so it doesn't count against the free plan's 10 ms per request).
 * guess-library.json is written by `npm run library`; see the README's
 * "Going live on Cloudflare".
 */

// @ts-expect-error: made by `opennextjs-cloudflare build`
import { default as handler } from "../.open-next/worker.js";
import library from "./guess-library.json";

(globalThis as { __pixiqLibrary?: unknown }).__pixiqLibrary = library;

export default handler;
