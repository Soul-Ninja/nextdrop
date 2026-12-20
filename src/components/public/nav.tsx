"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bookmark } from "lucide-react";

// Primary navigation. Discovery sections live on the home page (anchors); platforms and the watchlist are pages.
export function PrimaryNav({root}: {root: string}) {
  const path = usePathname();
  const [hash, setHash] = useState("");
  useEffect(() => {
    const read = () => setHash(window.location.hash);
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, [path]);
  const home = path === root;
  const links = [
    {href: root, label: "Discover", on: home && !["#trending", "#theatres", "#ott"].includes(hash)},
    {href: root + "#trending", label: "Trending", on: home && hash === "#trending"},
    {href: root + "#theatres", label: "Theatres", on: home && hash === "#theatres"},
    {href: root + "#ott", label: "OTT releases", on: home && hash === "#ott"},
    {href: root + "/platforms", label: "Platforms", on: path.startsWith(root + "/platforms")},
    {href: root + "/watchlist", label: "Watchlist", on: path.startsWith(root + "/watchlist"), icon: true},
  ];
  return <nav aria-label="Primary" className="primary-nav">
    {links.map(link => <Link key={link.label} href={link.href} aria-current={link.on ? "page" : undefined}
      onClick={() => setHash(link.href.includes("#") ? link.href.slice(link.href.indexOf("#")) : "")}>
      {link.icon && <Bookmark aria-hidden="true" size={15}/>}{link.label}
    </Link>)}
  </nav>;
}
