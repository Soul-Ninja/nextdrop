import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { region } from "@/lib/domain/release";

export default async function Home() {
  const [jar,request] = await Promise.all([cookies(),headers()]);
  const locale = request.get("accept-language")?.split(",")[0]?.split(";")[0];
  let suggested: string | undefined;
  try { if (locale) suggested = new Intl.Locale(locale).region; } catch {}
  const code = [jar.get("nextdrop-region")?.value,request.get("x-vercel-ip-country"),suggested]
    .find(value => region.safeParse(value).success) ?? "IN";
  redirect("/"+code.toLowerCase());
}
