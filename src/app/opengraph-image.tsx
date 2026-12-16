import { ImageResponse } from "next/og";
import { getSite } from "@/lib/site";

export const alt = "Cars for sale with clear prices and inspection reports";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Shown when a page without its own photo is shared. */
export default async function Image() {
  const { name } = await getSite();
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 80, background: "#101820", color: "#E9E5DC" }}>
        <div style={{ display: "flex", fontSize: 44, color: "#D6A85C" }}>{name}</div>
        <div style={{ display: "flex", fontSize: 92, lineHeight: 1.05, letterSpacing: -3, maxWidth: 950 }}>Clear prices. Written inspection reports.</div>
      </div>
    ),
    size,
  );
}
