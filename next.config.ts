import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // Live rooms are tested with phones on the same Wi-Fi, which reach the dev server by the laptop's local address.
  // `npm run phone` opens it anywhere through a Cloudflare quick tunnel (*.trycloudflare.com).
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "172.*.*.*", "*.local", "*.trycloudflare.com"],
  partialPrefetching: true,
  // Who's That? became Guess Celebrity, Athlete and YouTuber, and those became one Faces topic
  // with Athletes, Celebrities and Creators as themes. Old links keep working, filters and all.
  async redirects() {
    const play = "/whos-that/play";
    const faces = "/guess/faces";
    const celebrities = "category=actors,comedians,public,singers";
    const c = (value: string) => [{ type: "query" as const, key: "c", value }];
    const noCategory = [{ type: "query" as const, key: "category" }];
    return [
      // Casino moved to its own site (taichenjie/casino). Point these at its address once it has one.
      { source: "/casino/:path*", destination: "/", permanent: false },
      { source: "/whos-that", destination: "/guess", permanent: true },
      { source: "/whos-that/review", destination: "/guess/review", permanent: true },
      { source: play, has: c("athletes"), destination: `${faces}?category=athletes`, permanent: true },
      { source: play, has: c("creators"), destination: `${faces}?category=creators`, permanent: true },
      { source: play, has: c("(?<role>singers|actors|comedians|public)"), destination: `${faces}?category=:role`, permanent: true },
      { source: play, has: [{ type: "query", key: "region", value: "korea" }], destination: `${faces}?${celebrities}`, permanent: true },
      { source: play, has: c("celebrities"), destination: `${faces}?${celebrities}`, permanent: true },
      { source: play, destination: "/guess", permanent: true },
      // Other filters in the link (sport=Football, vs=… for a challenge) carry over by themselves.
      { source: "/guess/athlete", destination: `${faces}?category=athletes`, permanent: true },
      { source: "/guess/youtuber", destination: `${faces}?category=creators`, permanent: true },
      { source: "/guess/celebrity", missing: noCategory, destination: `${faces}?${celebrities}`, permanent: true },
      { source: "/guess/celebrity", destination: faces, permanent: true },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
