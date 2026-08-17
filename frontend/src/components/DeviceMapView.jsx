import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet'
import L from 'leaflet'
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png'
import markerIcon from 'leaflet/dist/images/marker-icon.png'
import markerShadow from 'leaflet/dist/images/marker-shadow.png'
import 'leaflet/dist/leaflet.css'

// Every Leaflet import in the app lives in this file and nowhere else. It is loaded only through
// DeviceMap.jsx's React.lazy, so the bundler can keep all of it — 147 kB of JS and 15 kB of CSS,
// roughly a third of the whole app — out of the initial download. Importing from here anywhere
// else would pull it straight back into the main chunk, so don't.

// Leaflet's Icon.Default prepends its auto-detected imagePath to whatever URL
// we give it (doubling the path under a bundler); dropping the override
// restores the base Icon._getIconUrl, which uses our resolved URLs as-is.
delete L.Icon.Default.prototype._getIconUrl
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
})

// `located` has already been filtered and checked for emptiness by DeviceMap.jsx — a device with
// no coordinates never gets this far, and so never costs a download.
export default function DeviceMapView({ located, height, zoom }) {
  return (
    <div className="rounded-2xl overflow-hidden border-[1.5px] border-surf-var" style={{ height }}>
      <MapContainer center={[located[0].latitude, located[0].longitude]} zoom={zoom} style={{ height: '100%', width: '100%' }}>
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
