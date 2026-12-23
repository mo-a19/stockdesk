import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "pg", "ws"],
  // The PDF reads its fonts from disk, so they must be part of the deployed app.
  outputFileTracingIncludes: {
    "/orders/*/pdf": ["./node_modules/@fontsource/noto-sans/files/noto-sans-{latin,latin-ext,greek,cyrillic}-{400,600}-normal.woff"],
  },
  // Local data and tests are never part of the deployed app.
  outputFileTracingExcludes: {
    "/**": ["./.data/**", "./.env*", "./.claude/**", "./tests/**", "./test-results/**", "./docs/**"],
  },
  poweredByHeader: false,
  devIndicators: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
