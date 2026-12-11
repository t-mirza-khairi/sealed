import type { NextConfig } from "next";

// Lokal, /api/* diteruskan ke Axum oleh Next; di VPS Caddy yang meneruskannya.
const apiUrl = process.env.API_URL ?? "http://localhost:8080";
const HERO_ASSET_CACHE = "public, max-age=604800, stale-while-revalidate=2592000";

const config: NextConfig = {
  output: "standalone",
  async headers() {
    const cacheHeaders = [{ key: "Cache-Control", value: HERO_ASSET_CACHE }];
    return [
      { source: "/hero/:path*", headers: cacheHeaders },
      { source: "/hero-posters/:path*", headers: cacheHeaders },
      { source: "/fonts/:path*", headers: cacheHeaders },
    ];
  },
  async rewrites() {
    return [
      { source: "/auth/callback/google", destination: `${apiUrl}/api/auth/google/callback` },
      { source: "/api/:path*", destination: `${apiUrl}/api/:path*` },
    ];
  },
};

export default config;
