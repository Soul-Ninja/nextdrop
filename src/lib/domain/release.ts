import { countryCodes } from "./countries";
import { z } from "zod";

export const region = z.string().refine(
  code => countryCodes.includes(code),
  "Expected an ISO 3166-1 alpha-2 country code",
);

export const releaseType = z.enum([
  "theatrical", "digital_rental", "digital_purchase", "digital_unspecified",
  "subscription", "physical",
]);
export type ReleaseType = z.infer<typeof releaseType>;

export const status = z.enum([
  "confirmed", "reported", "conflicting", "estimated", "unknown", "streaming_now",
]);

const day = z.iso.date().refine(value => !value.startsWith("0000"));
export const timestamp = z.iso.datetime({ offset: true }).refine(
  value => Number.isFinite(Date.parse(value)) && !value.endsWith("-00:00"),
);

export const timing = z.discriminatedUnion("precision", [
  z.strictObject({ precision: z.literal("unknown") }),
  z.strictObject({ precision: z.literal("day"), date_start: day }),
  z.strictObject({
    precision: z.literal("month"),
    date_start: day.refine(value => value.endsWith("-01")),
  }),
  z.strictObject({
    precision: z.literal("range"), date_start: day, date_end: day,
  }).refine(value => value.date_start <= value.date_end),
  z.strictObject({ precision: z.literal("timestamp"), exact_at: timestamp }),
]);
export type Timing = z.infer<typeof timing>;

export const release = z.strictObject({
  title_id: z.uuid(),
  region,
  release_type: releaseType,
  provider_id: z.uuid().nullable(),
  edition_key: z.string().trim().min(1).nullable(),
  status,
  timing,
}).refine(event => event.status !== "streaming_now" ||
  (event.release_type === "subscription" && event.provider_id !== null))
  .refine(event => event.status !== "estimated" || event.timing.precision === "range")
  .refine(event => event.status !== "confirmed" ||
    (event.timing.precision !== "unknown" &&
      (event.release_type !== "subscription" || event.provider_id !== null)));

export type Release = z.infer<typeof release>;
