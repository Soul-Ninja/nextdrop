// Shown the moment a link is followed while the next page renders on the server, so a tap never looks ignored.
export default function Loading() {
  return <main id="main" className="site-frame inner-page" aria-busy="true">
    <p className="sr-only" role="status">Loading…</p>
    <div aria-hidden="true">
      <div className="skel skel-title"/>
      <div className="skel skel-line"/>
      <ol className="listing-grid">{Array.from({length: 12}, (_, i) => <li key={i}><div className="skel skel-poster"/></li>)}</ol>
    </div>
  </main>;
}
