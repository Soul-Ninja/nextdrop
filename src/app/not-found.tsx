import Link from "next/link";

export default function NotFound() {
  return <main id="main" className="site-frame not-found">
    <p className="marquee-title" aria-hidden="true">404</p>
    <h1 className="console-heading">This page is not on the radar</h1>
    <p className="text-muted-foreground">The link may be old, or the film has no upcoming cinema date listed.</p>
    <Link prefetch={false} href="/" className="pill pill-red">Back to the release radar</Link>
  </main>;
}
