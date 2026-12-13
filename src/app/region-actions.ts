"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { region } from "@/lib/domain/release";

export async function chooseRegion(form: FormData) {
  const country = region.safeParse(form.get("region"));
  if (!country.success) return;
  (await cookies()).set("nextdrop-region",country.data,{httpOnly:true,sameSite:"lax",path:"/",maxAge:31536000});
  redirect("/"+country.data.toLowerCase());
}
