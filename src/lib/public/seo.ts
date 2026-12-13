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

export function publicMetadata(path:string, title:string, description:string, eligible:boolean): Metadata {
  const origin = siteOrigin();
  return {
    title,description,
    ...(origin ? {alternates:{canonical:origin+path}} : {}),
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
