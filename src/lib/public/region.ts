import { notFound } from "next/navigation";
import { region } from "../domain/release";

// The country code a route segment names, or a 404. Metadata and pages run alongside the layout's own
// check, so each resolves the segment itself before using it (Intl.DisplayNames throws on non-codes).
export function regionCode(segment:string) {
  const code = region.safeParse(segment.toUpperCase());
  if (!code.success) notFound();
  return code.data;
}
