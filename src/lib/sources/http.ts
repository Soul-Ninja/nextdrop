import { get } from "node:https";
import { lookup } from "node:dns";
import ipaddr from "ipaddr.js";
import { setTimeout as sleep } from "node:timers/promises";

export function publicAddress(address: string) {
  return ipaddr.process(address).range() === "unicast";
}

export type Reply = { status: number; body: string; etag?: string; modified?: string; retry?: string };

export function request(url: URL, headers: Record<string, string>): Promise<Reply> {
  if (url.origin !== "https://api.themoviedb.org" || url.username || url.password)
    throw new Error("blocked endpoint");

  return new Promise((resolve, reject) => {
    // Validate the address actually used for this socket. HTTPS never follows redirects here.
    const req = get(url, {
      headers, agent: false, family: 4, signal: AbortSignal.timeout(10000),
      lookup(host, _, done) {
        lookup(host, 4, (error, address, family) => {
          if (error) return done(error, address, family);
          if (!publicAddress(address)) return done(new Error("blocked address"), "", 4);
          done(null, address, family);
        });
      },
    }, response => {
      const chunks: Buffer[] = [];
      let size = 0;
      response.on("error", reject);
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
    req.on("error", reject);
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
