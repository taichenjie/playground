import { NextResponse, type NextRequest } from "next/server";

/*
 * Locks the site when it's opened through the phone link (`npm run phone`).
 * That command starts the dev server with a fresh random PHONE_KEY and prints
 * a Cloudflare link that carries it (?key=…). The first visit with the right
 * key leaves a cookie, so later pages open without it. Anyone else who finds
 * the link gets "Locked".
 *
 * Requests from the laptop itself (localhost, or the same Wi-Fi) don't come
 * through Cloudflare, so they never need the key. Without PHONE_KEY (a normal
 * `npm run dev`, or a build) this does nothing.
 */

const COOKIE = "pixiq_phone";

/** The laptop or a phone on the same Wi-Fi: a local address, and nothing added by Cloudflare. */
function isLocal(request: NextRequest) {
  if (request.headers.has("cf-connecting-ip") || request.headers.has("cf-ray")) return false;
  const host = (request.headers.get("host") ?? "").replace(/:\d+$/, "");
  return /^(localhost|127\.0\.0\.1|\[::1\]|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|[\w-]+\.local)$/.test(host);
}

export function proxy(request: NextRequest) {
  const key = process.env.PHONE_KEY;
  if (!key || isLocal(request)) return NextResponse.next();

  if (request.cookies.get(COOKIE)?.value === key) return NextResponse.next();

  const url = request.nextUrl;
  if (url.searchParams.get("key") === key) {
    const clean = url.clone();
    clean.searchParams.delete("key");
    const res = NextResponse.redirect(clean);
    res.cookies.set(COOKIE, key, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30 });
    return res;
  }

  return new NextResponse("Locked. Open the link that `npm run phone` printed on the laptop.", {
    status: 401,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });
}

export const config = {
  // Everything except build files (scripts and styles hold nothing private).
  matcher: ["/((?!_next/static|favicon.ico).*)"],
};
