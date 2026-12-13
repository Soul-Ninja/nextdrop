import { z } from "zod";
import { timestamp } from "../domain/release";

export const sourcePage = z.strictObject({
  items: z.array(z.strictObject({
    source_id: z.uuid(),
    external_id: z.string().trim().min(1),
    canonical_url: z.httpUrl(),
    origin_key: z.string().trim().min(1),
    content_hash: z.string().trim().min(1),
    published_at: timestamp.nullable(),
    updated_at: timestamp.nullable(),
    fetched_at: timestamp,
    permitted_excerpt: z.string().nullable(),
  })),
  nextCursor: z.string().min(1).nullable(),
});

export type SourcePage = z.infer<typeof sourcePage>;

export interface SourceAdapter {
  fetch(cursor: string | null): Promise<SourcePage>;
}
