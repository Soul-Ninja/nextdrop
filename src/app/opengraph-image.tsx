import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

// The link-preview card (WhatsApp, X, Discord…) for pages without their own artwork. Built once at build time.
export const alt = "NextDrop: release dates from cinemas to streaming";
export const size = {width: 1200, height: 630};
export const contentType = "image/png";

export default async function Image() {
  const michroma = await readFile(join(process.cwd(), "node_modules/@fontsource/michroma/files/michroma-latin-400-normal.woff"));
  return new ImageResponse(
    <div style={{width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", padding: "0 96px",
      background: "radial-gradient(70% 90% at 85% 0%, rgba(229,72,77,.22), transparent 70%), #0b0c10", color: "#f2f0ed"}}>
      <div style={{display: "flex", alignItems: "center", gap: 36}}>
        <svg width="132" height="132" viewBox="0 0 32 32">
          <path d="M8 8.5h4.2L16 15l3.8-6.5H24L16 21.5z" fill="#e5484d"/>
          <rect x="8" y="23.5" width="16" height="2.5" fill="#e5484d"/>
        </svg>
        <div style={{fontFamily: "Michroma", fontSize: 92, letterSpacing: 4}}>NEXTDROP</div>
      </div>
      <div style={{marginTop: 44, fontSize: 44, lineHeight: 1.3, color: "#a1a1aa", maxWidth: 900}}>
        Release dates from cinemas to streaming, counted down in your own time zone.
      </div>
    </div>,
    {...size, fonts: [{name: "Michroma", data: michroma, weight: 400, style: "normal"}]},
  );
}
