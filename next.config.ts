import type { NextConfig } from "next";

/**
 * Hostnames (e.g. your LAN IP) that may load dev-server assets. Needed when the app is opened
 * from a phone on the same Wi-Fi network: http://192.168.x.x:3000.
 */
const allowedDevOrigins = (process.env.ALLOWED_DEV_ORIGINS ?? "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

const nextConfig: NextConfig = {
  // Every SmartOrder screen is per-user and per-request (auth, live DB state), so the
  // static-shell model of Cache Components brings no benefit here. See docs/ARCHITECTURE.md.
  cacheComponents: false,
  allowedDevOrigins,
  poweredByHeader: false,
  serverExternalPackages: ["@node-rs/argon2"],
  images: {
    // Only bundled product photos/logos and tenant uploads may be optimised; no query strings.
    localPatterns: [
      { pathname: "/images/**", search: "" },
      { pathname: "/logos/**", search: "" },
      { pathname: "/api/files/**", search: "" },
    ],
    qualities: [70, 80],
    formats: ["image/webp"],
  },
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
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
