import type { ReactNode } from "react";
import { notFound, permanentRedirect } from "next/navigation";
import { region } from "@/lib/domain/release";
import { Footer, Header } from "@/components/public/shell";

export default async function RegionalLayout({children,params}:{children:ReactNode;params:Promise<{region:string}>}) {
  const value = (await params).region;
  const code = region.safeParse(value.toUpperCase());
  if (!code.success) notFound();
  if (value !== value.toLowerCase()) permanentRedirect("/"+value.toLowerCase());
  return <><a href="#main" className="sr-only focus:not-sr-only">Skip to content</a>
    <Header region={code.data}/>{children}<Footer region={code.data}/></>;
}
