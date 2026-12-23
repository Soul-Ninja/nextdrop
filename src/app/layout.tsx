import type { ReactNode } from "react";
import "@fontsource-variable/saira/wdth.css";
import "@fontsource/michroma/latin-400.css";
import "./globals.css";
import { Analytics } from "@vercel/analytics/next";
import { siteOrigin } from "@/lib/public/seo";

export const metadata = {
  title: {default:"NextDrop",template:"%s · NextDrop"},
  ...(siteOrigin() ? {metadataBase:new URL(siteOrigin()!)} : {}),
};

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}<Analytics/></body></html>;
}
