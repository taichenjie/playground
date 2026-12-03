import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // Live rooms are tested with phones on the same Wi-Fi, which reach the dev server by the laptop's local address.
  // `npm run phone` opens it anywhere through a Cloudflare quick tunnel (*.trycloudflare.com).
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "172.*.*.*", "*.local", "*.trycloudflare.com"],
  partialPrefetching: true,
  // Who's That? became the Guess sections (Celebrity, Athlete and YouTuber). Old links keep working.
  async redirects() {
    const play = "/whos-that/play";
    const c = (value: string) => [{ type: "query" as const, key: "c", value }];
    return [
      { source: "/whos-that", destination: "/guess", permanent: true },
      { source: "/whos-that/review", destination: "/guess/review", permanent: true },
      { source: play, has: c("athletes"), destination: "/guess/athlete", permanent: true },
      { source: play, has: c("creators"), destination: "/guess/youtuber", permanent: true },
      { source: play, has: c("(?<role>singers|actors|comedians|public)"), destination: "/guess/celebrity?category=:role", permanent: true },
      { source: play, has: [{ type: "query", key: "region", value: "korea" }], destination: "/guess/celebrity", permanent: true },
      { source: play, has: c("celebrities"), destination: "/guess/celebrity", permanent: true },
      { source: play, destination: "/guess", permanent: true },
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
