import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet'
import L from 'leaflet'
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png'
import markerIcon from 'leaflet/dist/images/marker-icon.png'
import markerShadow from 'leaflet/dist/images/marker-shadow.png'
import 'leaflet/dist/leaflet.css'

// Leaflet's Icon.Default prepends its auto-detected imagePath to whatever URL
// we give it (doubling the path under a bundler); dropping the override
// restores the base Icon._getIconUrl, which uses our resolved URLs as-is.
delete L.Icon.Default.prototype._getIconUrl
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
})

const THAILAND_CENTER = [13.75, 100.5]

export default function DeviceMap({ devices, height = '520px', zoom = 12, emptyMessage = 'ไม่มีอุปกรณ์ที่มีพิกัด' }) {
  const located = (devices || []).filter((d) => d.latitude != null && d.longitude != null)
  const center = located.length > 0 ? [located[0].latitude, located[0].longitude] : THAILAND_CENTER

  if (located.length === 0) {
    return (
      <div className="rounded-2xl border-[1.5px] border-surf-var flex items-center justify-center text-on-surf-var text-sm" style={{ height }}>
        {emptyMessage}
      </div>
    )
  }

  return (
    <div className="rounded-2xl overflow-hidden border-[1.5px] border-surf-var" style={{ height }}>
      <MapContainer center={center} zoom={zoom} style={{ height: '100%', width: '100%' }}>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {located.map((d) => (
          <Marker key={d.id} position={[d.latitude, d.longitude]}>
            <Popup>
              <div className="text-xs font-bold text-on-surface">{d.plotName || 'ยังไม่ผูกแปลง'}</div>
              <div className="text-2xs text-on-surf-var mt-0.5">อุปกรณ์: {d.id}</div>
              {d.ownerName && <div className="text-2xs text-on-surf-var">เจ้าของ: {d.ownerName}</div>}
              {d.ownerEmail && <div className="text-2xs text-on-surf-var">{d.ownerEmail}</div>}
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  )
}
