import type { NextConfig } from "next";

// Rewrites are fixed at build time, so a missing address must fail the deployment, not the live site.
if (process.env.VERCEL && !process.env.API_URL) {
  throw new Error("Set API_URL to the Express server's address in Vercel before deploying.");
}
const apiUrl = process.env.API_URL ?? "http://localhost:4000";

const config: NextConfig = {
  poweredByHeader: false,
  // The browser only talks to this origin, which keeps the session cookie first-party.
  rewrites: async () => [{ source: "/api/:path*", destination: `${apiUrl}/api/:path*` }],
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "same-origin" },
      ],
    },
  ],
};

export default config;
