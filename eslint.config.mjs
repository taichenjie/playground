import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Wrangler's local build output for the rooms server.
    "**/.wrangler/**",
    // The Cloudflare build (OpenNext).
    ".open-next/**",
    // Local-only data and scratch files (git-ignored).
    "data/**",
  ]),
]);

export default eslintConfig;
