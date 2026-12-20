"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bookmark, Search } from "lucide-react";

// Primary navigation: every item is its own page, marked current by path.
export function PrimaryNav({root}: {root: string}) {
  const path = usePathname();
  const under = (page: string) => path === root + page || path.startsWith(root + page + "/");
  const links = [
    {href: root, label: "Discover", on: path === root},
    {href: root + "/trending", label: "Trending", on: under("/trending")},
    {href: root + "/theatres", label: "Theatres", on: under("/theatres")},
    {href: root + "/ott", label: "OTT releases", on: under("/ott")},
    {href: root + "/platforms", label: "Platforms", on: under("/platforms")},
    {href: root + "/search", label: "Search", on: under("/search"), icon: Search},
    {href: root + "/watchlist", label: "Watchlist", on: under("/watchlist"), icon: Bookmark},
  ];
  return <nav aria-label="Primary" className="primary-nav">
    {links.map(({href, label, on, icon: Icon}) => <Link key={label} href={href} aria-current={on ? "page" : undefined}>
      {Icon && <Icon aria-hidden="true" size={15}/>}{label}
    </Link>)}
  </nav>;
}
