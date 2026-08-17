import { lazy, Suspense } from 'react'

// Same split as DeviceMap.jsx, and for the same reason: everything Leaflet sits behind this
// boundary so no route that isn't drawing a map pays for it. This one is reached from a single
// button on แปลงของฉัน, which makes it the clearest case in the app for loading on demand.
const BoundaryEditorView = lazy(() => import('./BoundaryEditorView.jsx'))

function Placeholder({ children }) {
  return (
    <div className="rounded-2xl border-[1.5px] border-surf-var flex items-center justify-center text-on-surf-var text-sm h-[420px] md:h-[520px]">
      {children}
    </div>
  )
}

export default function BoundaryEditor({ device, ...props }) {
  // Without coordinates there is no sensible place to open the map. Centring on the country and
  // asking a farmer to find their own field from 1,500 km up is not a usable starting point, and
  // an outline drawn from that far out would be evidence of nothing.
  if (!device || device.latitude == null || device.longitude == null) {
    return <Placeholder>ยังไม่ทราบพิกัดอุปกรณ์ จึงยังวาดขอบเขตไม่ได้</Placeholder>
  }

  return (
    <Suspense fallback={<Placeholder>กำลังโหลดแผนที่...</Placeholder>}>
      <BoundaryEditorView center={[device.latitude, device.longitude]} {...props} />
    </Suspense>
  )
}
