import { MapContainer, TileLayer, Marker, Popup, Polygon } from 'react-leaflet'
import L from 'leaflet'
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png'
import markerIcon from 'leaflet/dist/images/marker-icon.png'
import markerShadow from 'leaflet/dist/images/marker-shadow.png'
import 'leaflet/dist/leaflet.css'
// Satellite, not streets. This map used to draw standard OSM tiles, which show roads and show no
// land at all: a farmer looking for their own paddy saw an expressway interchange and a few sois,
// with nothing on screen that corresponds to a field edge. See mapTiles.js for the licensing note.
import { SATELLITE_URL, LABELS_URL, SATELLITE_ATTRIBUTION, MAX_ZOOM, MAX_NATIVE_ZOOM } from './mapTiles.js'
import { toLatLngs } from './geoArea.js'
import { WATER_STRONG } from './dashboard/statusColors.js'

// Leaflet is imported here and in BoundaryEditorView.jsx, and nowhere else. Both are reached only
// through a React.lazy boundary, which is what keeps 147 kB of JS and 15 kB of CSS — roughly a
// third of the whole app — out of the initial download. Importing Leaflet from a module that is
// not behind such a boundary pulls all of it straight back into the main chunk.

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
//
// boundaryGeoJson is drawn but never editable here. Editing lives on แปลงของฉัน, behind a
// deliberate button press: a boundary is evidence, and a shape that can be nudged by a stray tap
// on the screen a farmer checks every morning is not evidence of much.
export default function DeviceMapView({ located, height, zoom, boundaryGeoJson = null }) {
  const boundary = boundaryGeoJson ? toLatLngs(boundaryGeoJson) : null
  return (
    <div className="rounded-2xl overflow-hidden border-[1.5px] border-surf-var" style={{ height }}>
      <MapContainer center={[located[0].latitude, located[0].longitude]} zoom={zoom} maxZoom={MAX_ZOOM} style={{ height: '100%', width: '100%' }}>
        <TileLayer attribution={SATELLITE_ATTRIBUTION} url={SATELLITE_URL} maxZoom={MAX_ZOOM} maxNativeZoom={MAX_NATIVE_ZOOM} />
        <TileLayer url={LABELS_URL} maxZoom={MAX_ZOOM} maxNativeZoom={MAX_NATIVE_ZOOM} />
        {/* Same white casing over a translucent fill as the editor draws, so the shape a farmer
            saved is the shape they recognise here. */}
        {boundary && boundary.length >= 3 && (
          <Polygon positions={boundary} pathOptions={{ color: '#f8fafc', weight: 3, fillColor: WATER_STRONG, fillOpacity: 0.2 }} />
        )}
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
