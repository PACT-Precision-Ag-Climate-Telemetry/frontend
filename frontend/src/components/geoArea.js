// A second copy of mock-server/src/boundary.js's geodesicAreaRai, and a deliberate one.
//
// The editor shows the area updating as a vertex is dragged. The alternative to duplicating this
// is a network round trip per pointer move, which is worse in every way. So the formula lives
// twice, and the two copies are kept honest by boundary.test.js — the same fixtures, the same
// expected numbers.
//
// This copy is DISPLAY ONLY. The figure that gets stored, compared against areaRai, and read by a
// verifier is always the one the server computes from the submitted geometry. If these two ever
// disagree, the server is right. Nothing here may become an input to anything.
//
// Only the area is duplicated. Ring validation — self-intersection, vertex count, size limits —
// deliberately is not: there is one authority for whether a shape is acceptable, it lives on the
// server, and its rejection messages are already written for a farmer to read.

const EARTH_RADIUS_M = 6378137.0
const SQM_PER_RAI = 1600
const D2R = Math.PI / 180

// Takes a GeoJSON ring: [lng, lat] positions, closed or open.
export function geodesicAreaRai(ring) {
  const pts = ring.length > 1
    && ring[0][0] === ring[ring.length - 1][0]
    && ring[0][1] === ring[ring.length - 1][1]
    ? ring.slice(0, -1)
    : ring
  if (pts.length < 3) return 0

  let sum = 0
  for (let i = 0; i < pts.length; i++) {
    const [lng1, lat1] = pts[i]
    const [lng2, lat2] = pts[(i + 1) % pts.length]
    sum += (lng2 - lng1) * D2R * (2 + Math.sin(lat1 * D2R) + Math.sin(lat2 * D2R))
  }
  return Math.abs((sum * EARTH_RADIUS_M * EARTH_RADIUS_M) / 2) / SQM_PER_RAI
}

// The editor holds vertices in Leaflet's [lat, lng] order because that is what every react-leaflet
// component wants. GeoJSON is [lng, lat]. These two functions are the only places the app crosses
// between them — the swap is invisible when you get it wrong, so it happens once, here.
export function toGeoJsonPolygon(latLngs) {
  const ring = latLngs.map(([lat, lng]) => [lng, lat])
  ring.push(ring[0])
  return { type: 'Polygon', coordinates: [ring] }
}

export function toLatLngs(geoJson) {
  const ring = geoJson.coordinates[0]
  const open = ring.length > 1
    && ring[0][0] === ring[ring.length - 1][0]
    && ring[0][1] === ring[ring.length - 1][1]
    ? ring.slice(0, -1)
    : ring
  return open.map(([lng, lat]) => [lat, lng])
}

export function areaRaiOf(latLngs) {
  if (latLngs.length < 3) return 0
  return geodesicAreaRai(toGeoJsonPolygon(latLngs).coordinates[0])
}
