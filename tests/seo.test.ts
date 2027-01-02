import assert from "node:assert/strict";
import test from "node:test";
import { crawlRules, movieSchema, publicMetadata, serializeSchema, siteOrigin } from "../src/lib/public/seo";

test("configured origins and escaped JSON-LD are safe and conservative",()=>{
  assert.equal(siteOrigin("https://example.invalid/"),"https://example.invalid");
  assert.equal(siteOrigin("https://example.invalid/something"),undefined);
  assert.equal(siteOrigin("http://example.invalid"),undefined);
  assert.equal(siteOrigin("https://name:secret@example.invalid"),undefined);
  assert.equal(publicMetadata("/in","India","Title",false).robots &&
    JSON.stringify(publicMetadata("/in","India","Title",false).robots),'{"index":false,"follow":true}');
  const title = {id:"80300000-0000-4000-8000-000000000001",title:"</script> Lantern",release_year:2026};
  const json = serializeSchema(movieSchema("https://example.invalid","IN",title));
  assert.ok(!json.includes("<"));
  const graph = JSON.parse(json);
  assert.equal(graph["@graph"][0].name,title.title);
  assert.deepEqual(Object.keys(graph["@graph"][0]),["@type","@id","name","url"]);
  assert.deepEqual(graph["@graph"][1].itemListElement.map((row:{position:number})=>row.position),[1,2]);
});

const host = process.env.NEXTDROP_TEST_SEO_URL;
const canonical = "https://nextdrop.example";
const id = "80300000-0000-4000-8000-000000000001";
const evening = "80400000-0000-4000-8000-000000000001";
test("crawler sees consistent metadata, canonical URLs and verified structured data",{skip:!host},async ()=>{
  async function get(path:string,status = 200) {
    const response = await fetch(host+path, {headers:{"user-agent":"Googlebot"},redirect:"manual"});
    assert.equal(response.status,status,path);
    return response;
  }
  const allowed = ["/in","/in/titles/"+id,"/in/titles/"+evening,"/ca/titles/"+id];
  const xml = await (await get("/sitemap.xml")).text();
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
  // Verified pages, plus India's discovery pages and the titles and platforms they list; nothing else.
  for (const path of [...allowed,"/in/trending","/in/theatres","/in/ott","/in/platforms"]) assert.ok(locs.includes(canonical+path),path);
  assert.ok(locs.every(loc=>allowed.includes(loc.slice(canonical.length)) ||
    /^\/in(\/(trending|theatres|ott|platforms)|\/platforms\/\d+|\/(movie|tv)\/\d+)?$/.test(loc.slice(canonical.length))),"unexpected sitemap URL");
  assert.equal(new Set(locs).size,locs.length);
  const robots = await (await get("/robots.txt")).text();
  assert.match(robots,/Sitemap: https:\/\/nextdrop\.example\/sitemap\.xml/);
  for (const path of allowed) {
    const html = await (await get(path)).text();
    assert.match(html,/<meta name="robots" content="index, follow"/);
    assert.ok(html.includes(`rel="canonical" href="${canonical+path}"`));
    assert.match(html,/<meta name="description" content="[^"]+/);
    assert.equal([...html.matchAll(/<h1(?:\s|>)/g)].length,1);
    if (path.includes("/titles/")) {
      const script = html.match(/<script type="application\/ld\+json">([^<]+)<\/script>/);
      assert.ok(script);
      const graph = JSON.parse(script[1])["@graph"];
      assert.equal(graph[0]["@type"],"Movie");
      assert.equal(graph[0].url,canonical+path);
      assert.ok(html.includes(">"+graph[0].name+"</h1>"));
      assert.equal(graph[1].itemListElement[0].item,canonical+path.slice(0,3));
    } else {
      assert.ok(html.includes('href="/in/titles/'+evening+'"'));
    }
  }
  for (const path of ["/in?q=Fixture","/in/watchlist","/gb","/gb/titles/"+id,
    "/ca","/us/titles/"+id,"/in/titles/"+id+"?cursor=24"]) {
    const html = await (await get(path)).text();
    assert.match(html,/<meta name="robots" content="noindex, (?:no)?follow"/);
    assert.ok(!html.includes('type="application/ld+json"'));
    if (path.startsWith("/gb/titles/")) assert.ok(html.includes('rel="canonical" href="'+canonical+'/in/titles/'+id+'"'));
  }
  await get("/in/titles/80300000-0000-4000-8000-000000000002",404);
  const redirect = await get("/IN/titles/"+id,308);
  assert.ok(redirect.headers.get("location")?.endsWith("/in/titles/"+id));
});

// Google/RFC 9309 matching: the longest matching rule wins, Allow on a tie; "*" is any run, "$" ends the path.
function allowed(agent: string, path: string) {
  const groups = crawlRules();
  const group = groups.find(g => g.userAgent !== "*" && [g.userAgent].flat().includes(agent)) ?? groups.find(g => g.userAgent === "*")!;
  const match = (rule: string) => new RegExp("^" + rule.replace(/[.+?^{}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\\\$$|\$$/, "$")).test(path);
  let best = {length: -1, allow: true};
  for (const [list, allow] of [[group.allow, true], [group.disallow, false]] as const)
    for (const rule of [list ?? []].flat()) if (match(rule) && (rule.length > best.length || (rule.length === best.length && allow))) best = {length: rule.length, allow};
  return best.allow;
}

test("robots keeps crawlers to the India pages and out of endless query and region pages", () => {
  for (const path of ["/", "/in", "/in/movie/550", "/in/tv/1399", "/in/ott", "/in/platforms/8"]) assert.equal(allowed("Googlebot", path), true, path);
  for (const path of ["/us", "/us/tv/73806", "/gb/movie/550", "/in/ott?when=dates", "/in/trending?page=2", "/in/search?q=dune", "/in/watchlist"])
    assert.equal(allowed("Googlebot", path), false, path);
  for (const path of ["/", "/in", "/in/movie/550"]) assert.equal(allowed("ClaudeBot", path), false, path);
});

test("every page carries link-preview tags: a title's artwork when it has one, the site card otherwise", () => {
  const plain = publicMetadata("/in", "India release radar", "Dates.", true);
  assert.deepEqual(plain.openGraph?.images, [{url: "/opengraph-image", width: 1200, height: 630}]);
  const film = publicMetadata("/in/movie/550", "Fight Club (1999)", "Dates.", true, "https://image.tmdb.org/t/p/w1280/x.jpg");
  assert.deepEqual(film.openGraph?.images, [{url: "https://image.tmdb.org/t/p/w1280/x.jpg", width: 1280, height: 720}]);
  assert.equal(film.openGraph?.title, "Fight Club (1999)");
});

test("homepages and platforms pages outside India go to the per-visit route; India and inner pages are left alone", async () => {
  const { NextRequest } = await import("next/server");
  const { proxy } = await import("../src/proxy");
  const target = (path: string) => proxy(new NextRequest("https://example.test" + path)).headers.get("x-middleware-rewrite");
  assert.equal(target("/us"), "https://example.test/us/now");
  assert.equal(target("/gb"), "https://example.test/gb/now");
  assert.equal(target("/us/platforms"), "https://example.test/us/now/platforms");
  assert.equal(target("/in"), null);
  assert.equal(target("/in/platforms"), null);
  assert.equal(target("/us/trending"), null);
  assert.equal(target("/us/platforms/8"), null);
});

test("shared pages carry CDN caching on full loads only, never on in-app requests", async () => {
  const {default: config} = await import("../next.config");
  const rules = await config.headers!();
  const rule = (path: string) => rules.find(r => new RegExp("^" + r.source
    .replace(/:\w+\(([^)]+)\)/g, "($1)").replace(/\\\\/g, "\\") + "$").test(path));
  for (const path of ["/in", "/in/platforms", "/in/movie/550", "/in/tv/1399", "/in/trending", "/in/ott", "/in/theatres", "/in/platforms/8"]) {
    const found = rule(path);
    assert.ok(found, path + " is cached");
    assert.deepEqual(found.missing, [{type: "header", key: "rsc"}], path + " skips in-app requests");
  }
  assert.equal(rule("/in/search"), undefined, "search stays uncached");
  assert.equal(rule("/in/watchlist"), undefined);
  assert.match(rule("/in/trending")!.headers[0].value, /max-age=900/);
  assert.match(rule("/in")!.headers[0].value, /max-age=900/);
  assert.equal(rule("/in/privacy"), undefined);
});
