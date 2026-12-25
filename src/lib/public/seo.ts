import type { Metadata } from "next";
import { countryNames, type Title } from "./domain";

export function siteOrigin(value = process.env.SITE_ORIGIN): string | undefined {
  if (!value) return;
  try {
    const url = new URL(value);
    if (url.username || url.password || url.pathname !== "/" || url.search || url.hash) return;
    if (url.protocol === "https:" || (url.protocol === "http:" &&
      ["localhost","127.0.0.1","[::1]"].includes(url.hostname))) return url.origin;
  } catch {}
}

export const radarPath = (region:string) => "/" + region.toLowerCase();
export const moviePath = (region:string,id:string) => radarPath(region) + "/titles/" + id.toLowerCase();

// image: a title's own artwork (TMDB backdrop) for link previews; without it the site's share card is used.
export function publicMetadata(path:string, title:string, description:string, eligible:boolean, image?: string | null): Metadata {
  const origin = siteOrigin();
  return {
    title,description,
    ...(origin ? {alternates:{canonical:origin+path}} : {}),
    openGraph:{type:"website", siteName:"NextDrop", title, description, ...(origin ? {url:origin+path} : {}),
      images:[image ? {url:image, width:1280, height:720} : {url:"/opengraph-image", width:1200, height:630}]},
    twitter:{card:"summary_large_image", title, description, images:[image ?? "/opengraph-image"]},
    robots:{index:Boolean(origin && eligible),follow:true},
  };
}

export function movieSchema(origin:string,region:string,movie:Title) {
  const url = origin + moviePath(region,movie.id);
  return {
    "@context":"https://schema.org",
    "@graph":[
      {"@type":"Movie","@id":url+"#movie",name:movie.title,url},
      {"@type":"BreadcrumbList",itemListElement:[
        {"@type":"ListItem",position:1,name:countryNames.of(region)+" release radar",item:origin+radarPath(region)},
        {"@type":"ListItem",position:2,name:movie.title,item:url},
      ]},
    ],
  };
}

export function serializeSchema(value:object) {
  return JSON.stringify(value).replace(/</g,"\\u003c");
}

// Countries whose TMDB discovery and title pages search engines may index. Dates on them are labelled
// "listed, not verified"; release-database pages keep the confirmed-only rule (public_movie_seo).
// shortcut: India only, as the pilot market; add a country once its listings are reviewed.
export const indexedRegion = (code: string) => code === "IN";

// Crawl rules. Every page links to more TMDB titles in every country, so an open crawl never ends and each new
// page costs an ISR write. Search engines get the India pages without query strings (the sitemap's set and
// what links from it); AI-training crawlers, which send no visitors, get nothing.
export const AI_CRAWLERS = ["ClaudeBot", "anthropic-ai", "GPTBot", "CCBot", "Bytespider", "Amazonbot", "meta-externalagent", "Diffbot", "Omgilibot"];
export function crawlRules() {
  return [
    {userAgent: AI_CRAWLERS, disallow: "/"},
    {userAgent: "*", allow: ["/$", "/in$", "/in/"], disallow: ["/", "/in/*?", "/in/search", "/in/watchlist", "/api/"], crawlDelay: 5},
  ];
}
