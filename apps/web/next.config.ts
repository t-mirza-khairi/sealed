import type { NextConfig } from "next";

// Lokal, /api/* diteruskan ke Axum oleh Next; di VPS Caddy yang meneruskannya.
const apiUrl = process.env.API_URL ?? "http://localhost:8080";

const config: NextConfig = {
  output: "standalone",
  async rewrites() {
    return [
      { source: "/auth/callback/google", destination: `${apiUrl}/api/auth/google/callback` },
      { source: "/api/:path*", destination: `${apiUrl}/api/:path*` },
    ];
  },
};

export default config;
