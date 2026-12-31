import { Agent, get } from "node:https";
import { lookup } from "node:dns";
import ipaddr from "ipaddr.js";
import { setTimeout as sleep } from "node:timers/promises";

export function publicAddress(address: string) {
  return ipaddr.process(address).range() === "unicast";
}

export type Reply = { status: number; body: string; etag?: string; modified?: string; retry?: string };

// The only hosts this server reads: TMDB and Movie of the Night's Streaming Availability API.
const ORIGINS = new Set(["https://api.themoviedb.org", "https://api.movieofthenight.com"]);

// Connections to the two hosts are kept open and reused, so a page's TMDB calls skip a fresh TLS handshake each.
// Every new socket still passes the address check below before it connects; reused ones passed it when opened.
const pool = new Agent({ keepAlive: true, maxSockets: 32 });

export function request(url: URL, headers: Record<string, string>): Promise<Reply> {
  if (!ORIGINS.has(url.origin) || url.username || url.password)
    throw new Error("blocked endpoint");

  return new Promise((resolve, reject) => {
    // TMDB can reset the socket right after an error status (404, 401) is sent. The status is still the
    // answer, so keep it; only a 200 needs its whole body.
    let status: number | undefined;
    const chunks: Buffer[] = [];
    const fail = (error: Error) => status && status !== 200 && status !== 304
      ? resolve({ status, body: Buffer.concat(chunks).toString() }) : reject(error);
    // Validate the address actually used for this socket. HTTPS never follows redirects here.
    const req = get(url, {
      headers, agent: pool, family: 4, signal: AbortSignal.timeout(10000),
      lookup(host, _, done) {
        lookup(host, 4, (error, address, family) => {
          if (error) return done(error, address, family);
          if (!publicAddress(address)) return done(new Error("blocked address"), "", 4);
          done(null, address, family);
        });
      },
    }, response => {
      status = response.statusCode;
      let size = 0;
      response.on("error", fail);
      response.on("data", chunk => {
        size += chunk.length;
        if (size > 2_000_000) response.destroy(new Error("oversized response"));
        else chunks.push(chunk);
      });
      response.on("end", () => resolve({
        status: response.statusCode ?? 0, body: Buffer.concat(chunks).toString(),
        etag: response.headers.etag, modified: response.headers["last-modified"],
        retry: response.headers["retry-after"],
      }));
    });
    req.on("error", fail);
  });
}

export async function retry(read: () => Promise<Reply>, wait = (ms: number) => sleep(ms)) {
  for (let attempt = 0; ; attempt++) {
    let response: Reply;
    try {
      response = await read();
    } catch (error) {
      if (!["ABORT_ERR","ETIMEDOUT","ECONNRESET","EAI_AGAIN","ECONNREFUSED"].includes(
        (error as NodeJS.ErrnoException).code ?? "")) throw error;
      response = { status: 503, body: "" };
    }
    const { status, retry } = response;
    if (status === 200 || status === 304) return response;
    if (attempt >= 2 || (status < 500 && status !== 429 && status !== 408))
      throw new Error("source HTTP failure");
    const minimum = retry && /^\d+$/.test(retry) ? Number(retry) * 1000
      : (Date.parse(retry ?? "") - Date.now()) || 0;
    if (minimum > 60000) throw new Error("retry deferred");
    await wait(Math.max(minimum, 250 * 2 ** attempt * (1 + Math.random())));
  }
}
