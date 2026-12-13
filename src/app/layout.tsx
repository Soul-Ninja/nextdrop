import type { ReactNode } from "react";
import "./globals.css";
import { siteOrigin } from "@/lib/public/seo";

export const metadata = {
  title: {default:"NextDrop",template:"%s · NextDrop"},
  ...(siteOrigin() ? {metadataBase:new URL(siteOrigin()!)} : {}),
};

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
