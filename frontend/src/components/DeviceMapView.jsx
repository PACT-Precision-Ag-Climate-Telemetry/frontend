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

// Satellite, not streets. The map used to draw standard OSM tiles, which show roads and show no
// land at all: a farmer looking for their own paddy saw an expressway interchange and a few sois,
// with nothing on screen that corresponds to a field edge. That was tolerable while the map only
// had to place one pin. It is not tolerable now that a farmer is expected to trace a boundary on
// it — there was literally nothing to trace.
//
// Esri World Imagery is free and needs no key. Its terms are written for non-commercial and ArcGIS
// use, so a commercial carbon platform must settle licensing before production; the alternatives
// are Mapbox Satellite (clear commercial terms, needs a key) and GISTDA imagery (most defensible
// for a Thai TGO submission). That decision is one line, because the URL lives here and nowhere
// else, and an env var overrides it without a rebuild of anything but config.
//
// Note the {z}/{y}/{x} order — Esri inverts the y/x of the more common {z}/{x}/{y} scheme, and
// getting it wrong yields tiles that load successfully and show the wrong part of the planet.
const SATELLITE_URL = import.meta.env.VITE_SATELLITE_TILE_URL
  || 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
// Imagery alone is a brown blur to orient yourself in. This transparent overlay puts road and
// place names back on top, which is how a farmer finds their village before they find their field.
const LABELS_URL = import.meta.env.VITE_SATELLITE_LABELS_TILE_URL
  || 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}'
const SATELLITE_ATTRIBUTION = 'Tiles &copy; <a href="https://www.esri.com/">Esri</a> — Source: Esri, Maxar, Earthstar Geographics'
// World Imagery stops serving above 19 in most of Thailand. Leaflet would otherwise keep zooming
// and render grey voids where a farmer is trying to place a vertex.
const MAX_ZOOM = 19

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
      <MapContainer center={[located[0].latitude, located[0].longitude]} zoom={zoom} maxZoom={MAX_ZOOM} style={{ height: '100%', width: '100%' }}>
        <TileLayer attribution={SATELLITE_ATTRIBUTION} url={SATELLITE_URL} maxZoom={MAX_ZOOM} />
        <TileLayer url={LABELS_URL} maxZoom={MAX_ZOOM} />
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
