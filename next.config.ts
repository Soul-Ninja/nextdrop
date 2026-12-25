import type { NextConfig } from "next";

const config: NextConfig = {
  agentRules: false,
  experimental: {agentUpgrade:false},
  devIndicators:false,
  // Movie and series pages render per visit (no ISR writes) but are the same for everyone, so Vercel's CDN keeps the
  // full page for an hour and serves it stale for a day while refreshing. CDN caching is not ISR storage. In-app
  // requests (RSC header) are never marked: their data or redirect must not be stored at the page's address.
  async headers() {
    return [{source: "/:region([a-z]{2})/:kind(movie|tv)/:id(\\d+)", missing: [{type: "header", key: "rsc"}],
      headers: [{key: "Vercel-CDN-Cache-Control", value: "max-age=3600, stale-while-revalidate=86400"}]}];
  },
};
export default config;
