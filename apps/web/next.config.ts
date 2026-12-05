import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

const workspaceRoot = fileURLToPath(new URL("../..", import.meta.url));

/**
 * In production the browser calls /api on this same origin and Vercel forwards it to the Rell API,
 * so the session cookie stays first-party. Set RELL_API_ORIGIN at build time; unset means local dev.
 */
const apiOrigin = [process.env.NEXT_PUBLIC_RELL_API_ORIGIN, process.env.RELL_API_ORIGIN]
  .find((value) => value !== undefined && /^https?:\/\//.test(value))
  ?.replace(/\/$/, "");

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: ["@rell/core", "@rell/verify"],
  outputFileTracingRoot: workspaceRoot,
  turbopack: {
    root: workspaceRoot,
    resolveAlias: {
      // PRD 2.4: the browser bundle uses the wallet library's pinned SDK, not the server's newer copy.
      "@hiero-ledger/sdk": {
        browser: "./node_modules/@hiero-ledger/sdk/lib/browser.js",
        default: "./node_modules/@hiero-ledger/sdk/lib/index.js",
      },
    },
  },
  async rewrites() {
    return apiOrigin ? [{ source: "/api/:path*", destination: `${apiOrigin}/api/:path*` }] : [];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
    ];
  },
};

export default nextConfig;
