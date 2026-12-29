"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, X } from "lucide-react";

// Plays a YouTube video in an overlay on this site. The iframe exists only while the player is open,
// so closing it stops playback, and youtube-nocookie keeps YouTube from setting cookies until play.
export function TrailerButton({videoKey, title, className, children, onOpenChange}:
  {videoKey: string; title: string; className?: string; children: React.ReactNode; onOpenChange?: (open: boolean) => void}) {
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (open) dialog.current?.showModal(); onOpenChange?.(open); }, [open, onOpenChange]);
  return <>
    <button type="button" className={className} onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label={"Play " + title}>{children}</button>
    {open && <dialog ref={dialog} className="player" aria-label={title} onClose={() => setOpen(false)}
      onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
      <div className="player-frame">
        <iframe src={`https://www.youtube-nocookie.com/embed/${videoKey}?autoplay=1&rel=0&playsinline=1`} title={title}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen/>
      </div>
      <div className="player-bar">
        <p className="player-title">{title}</p>
        {/* Some uploads refuse embedding; YouTube itself still plays them. */}
        <a className="player-out" href={"https://www.youtube.com/watch?v=" + videoKey} target="_blank" rel="noopener noreferrer">
          YouTube <ArrowUpRight size={15} aria-hidden="true"/></a>
        <button type="button" className="player-close" onClick={() => dialog.current?.close()} aria-label="Close video" autoFocus>
          <X size={20} aria-hidden="true"/></button>
      </div>
    </dialog>}
  </>;
}
