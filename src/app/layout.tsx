import type { ReactNode } from "react";
import "@fontsource/anton/latin-400.css";

import "@fontsource-variable/dm-sans";
import "./globals.css";
import { siteOrigin } from "@/lib/public/seo";

export const metadata = {
  title: {default:"NextDrop",template:"%s · NextDrop"},
  ...(siteOrigin() ? {metadataBase:new URL(siteOrigin()!)} : {}),
};

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
