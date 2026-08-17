import { lazy, Suspense } from 'react'

// The map is the single most expensive thing the app ships — Leaflet plus react-leaflet is about
// a third of the JS bundle and a third of the CSS — and it is also the least urgent: no route
// needs it to render its first screen, and two of the app's routes (login and the whole
// registration wizard) never show a map at all. Splitting it out means a farmer on 4G in a field
// downloads it only once they land somewhere that actually draws one, and even there the credit
// and AWD cards paint first while it arrives.
const DeviceMapView = lazy(() => import('./DeviceMapView.jsx'))

// Same box in all three states — empty, loading, loaded — so nothing on the page moves when the
// chunk lands.
function MapBox({ height, children }) {
  return (
    <div className="rounded-2xl border-[1.5px] border-surf-var flex items-center justify-center text-on-surf-var text-sm" style={{ height }}>
      {children}
    </div>
  )
}

export default function DeviceMap({ devices, height = '520px', zoom = 12, emptyMessage = 'ไม่มีอุปกรณ์ที่มีพิกัด', boundaryGeoJson = null }) {
  // Filtering here rather than inside the lazy chunk: a device with no coordinates has no map to
  // draw, so it should not pay to download one.
  const located = (devices || []).filter((d) => d.latitude != null && d.longitude != null)

  if (located.length === 0) return <MapBox height={height}>{emptyMessage}</MapBox>

  return (
    <Suspense fallback={<MapBox height={height}>กำลังโหลดแผนที่...</MapBox>}>
      <DeviceMapView located={located} height={height} zoom={zoom} boundaryGeoJson={boundaryGeoJson} />
    </Suspense>
  )
}
