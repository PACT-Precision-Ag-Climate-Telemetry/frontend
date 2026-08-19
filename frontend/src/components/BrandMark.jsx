import { BRAND_NAME, BRAND_LOGO_SRC } from '../brand.js'

// The logo file is a full lockup — a 200x200 tile centred in a 680x300 canvas with the tagline
// beneath it — which is right for a login page and wrong for a 64px navbar: scaled to fit that
// height the tile would be 43px wide and the tagline an illegible smudge.
//
// So the tile is cropped out of it. Those four numbers are the tile's own bounds inside the SVG,
// and the crop is exact: everything around the tile in that region is transparent, so the rounded
// corners come through without the wrapper needing to round anything itself. If the logo file is
// ever redrawn, these are what have to change with it.
const TILE = { x: 240, y: 40, size: 200 }

export default function BrandMark({ size = 40, showName = true, className = '' }) {
  const scale = size / TILE.size
  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      <div className="shrink-0 overflow-hidden" style={{ width: size, height: size }}>
        <img
          src={BRAND_LOGO_SRC}
          // Decorative when the name is spelled out beside it; the alt would only be read twice.
          alt={showName ? '' : BRAND_NAME}
          aria-hidden={showName || undefined}
          className="max-w-none block"
          style={{ width: 680 * scale, marginLeft: -TILE.x * scale, marginTop: -TILE.y * scale }}
        />
      </div>
      {/* The name is desktop-only. On a phone the strip is 48px of very scarce vertical space
          shared with five partner logos, and each screen's own header already prints PACT
          directly underneath — spelling it twice inside 100px would be the duplication this
          lockup was assembled to remove. */}
      {showName && <span className="hidden md:inline text-xl font-extrabold text-primary leading-none">{BRAND_NAME}</span>}
    </div>
  )
}
