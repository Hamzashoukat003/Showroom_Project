import type { NextConfig } from "next";

// Car photos and the logo come from the showroom's public storage bucket, and from nowhere else.
const media = process.env.SHOWROOM_MEDIA_URL?.replace(/\/$/, "");

// Only a test copy of the showroom keeps its photos on this computer.
const local = /^http:\/\/localhost[:/]/.test(media ?? "");

const https = (process.env.NEXT_PUBLIC_SITE_URL ?? "").startsWith("https://");
const dev = process.env.NODE_ENV === "development";

// Without nonces, because partial prerendering cannot carry one (see the Next.js CSP guide). Staff pages show
// photos straight from the media bucket.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob:${media ? ` ${new URL(media).origin}` : ""}`,
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(https ? ["upgrade-insecure-requests"] : []),
].join("; ");

const nextConfig: NextConfig = {
  // Staff upload photos and papers through server actions. The showroom API takes 4 MB a file.
  experimental: { serverActions: { bodySizeLimit: "4.4mb" } },
  images: {
    remotePatterns: media ? [new URL(`${media}/**`)] : [],
    dangerouslyAllowLocalIP: local,
    // 90 is for car photos. Stored photos are at most 2048 pixels, so wider sizes would add nothing.
    qualities: [75, 90],
    deviceSizes: [640, 750, 828, 1080, 1200, 1600, 2048],
    // A photo never changes under the same name, so resized copies can be kept for 31 days.
    minimumCacheTTL: 2678400,
  },
  poweredByHeader: false,
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        { key: "Content-Security-Policy", value: csp },
        ...(https ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }] : []),
      ],
    },
  ],
  cacheComponents: true,
  partialPrefetching: true,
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
