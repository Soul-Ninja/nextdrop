import type { NextConfig } from "next";

const config: NextConfig = {
  agentRules: false,
  experimental: {agentUpgrade:false},
  devIndicators:false,
  // Movie, series, list and platform pages render per visit (no ISR writes) but are the same for everyone, so Vercel's CDN keeps the
  // full page for an hour and serves it stale for a day while refreshing. CDN caching is not ISR storage. In-app
  // requests (RSC header) are never marked: their data or redirect must not be stored at the page's address.
  async headers() {
    const fullPage = [{type: "header" as const, key: "rsc"}];
    return [{source: "/:region([a-z]{2})", missing: fullPage,
      headers: [{key: "Vercel-CDN-Cache-Control", value: "max-age=900, stale-while-revalidate=3600"}]},
    {source: "/:region([a-z]{2})/platforms", missing: fullPage,
      headers: [{key: "Vercel-CDN-Cache-Control", value: "max-age=3600, stale-while-revalidate=86400"}]},
    {source: "/:region([a-z]{2})/:kind(movie|tv)/:id(\\d+)", missing: fullPage,
      headers: [{key: "Vercel-CDN-Cache-Control", value: "max-age=3600, stale-while-revalidate=86400"}]},
    // Lists that change through the day (trending, dated releases, a platform's catalogue) are kept 15 minutes,
    // each address (filters included) on its own, so a shared link opened by many people renders once.
    {source: "/:region([a-z]{2})/:page(trending|ott|theatres)", missing: fullPage,
      headers: [{key: "Vercel-CDN-Cache-Control", value: "max-age=900, stale-while-revalidate=3600"}]},
    {source: "/:region([a-z]{2})/platforms/:id(\\d+)", missing: fullPage,
      headers: [{key: "Vercel-CDN-Cache-Control", value: "max-age=900, stale-while-revalidate=3600"}]}];
  },
};
export default config;
