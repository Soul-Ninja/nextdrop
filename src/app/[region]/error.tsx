"use client";

import Link from "next/link";
import { useParams } from "next/navigation";

// A page that failed to render: say so plainly and offer a retry, keeping the header and footer around it.
export default function RegionError({reset}: {error: Error & {digest?: string}; reset: () => void}) {
  const {region} = useParams<{region: string}>();
  return <main id="main" className="site-frame inner-page list-page">
    <h1 className="list-title">Something went wrong</h1>
    <p className="detail-empty">This page could not be loaded. It is usually a brief hiccup reaching our listings; trying again normally works.</p>
    <div className="title-actions">
      <button type="button" className="pill pill-red" onClick={reset}>Try again</button>
      <Link prefetch={false} href={"/" + (region ?? "in")} className="pill pill-line">Back to Discover</Link>
    </div>
  </main>;
}
