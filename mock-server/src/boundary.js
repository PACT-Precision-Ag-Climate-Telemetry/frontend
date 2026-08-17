// Geometry for farmer-drawn plot boundaries. Pure functions, no I/O — same shape as credit.js,
// forecast.js and climate.js, and testable the same way.
//
// COORDINATE ORDER: everything here speaks GeoJSON, which is [longitude, latitude]. Leaflet speaks
// [latitude, longitude]. The two are silently swappable and produce plausible-looking garbage when
// confused, so the conversion happens once, at the edge, in the frontend — never in this file.
//
// What this module is NOT for: the area it computes never reaches a credit calculation. `areaRai`
// on Plot stays the farmer's declared figure, because that is the number that should match their
// title deed. This is corroborating evidence and a cross-check, and the separation is the point.

// WGS84 semi-major axis, the same figure Leaflet's own projection uses.
const EARTH_RADIUS_M = 6378137.0
const SQM_PER_RAI = 1600
const D2R = Math.PI / 180

// A paddy smaller than a tenth of a rai is a mis-tap; one larger than a thousand rai is not a plot
// a single water-level sensor can speak for. Both are rejections rather than warnings — neither is
// a shape a farmer meant to draw.
export const MIN_AREA_RAI = 0.1
export const MAX_AREA_RAI = 1000

// GeoJSON rings are closed — the last position repeats the first. Every computation here wants the
// distinct vertices, so strip the repeat once rather than special-casing it in three places.
function openRing(ring) {
  if (ring.length < 2) return ring
  const first = ring[0]
  const last = ring[ring.length - 1]
  return first[0] === last[0] && first[1] === last[1] ? ring.slice(0, -1) : ring
}

// Spherical excess. A planar shoelace would under-report by roughly the cosine of the latitude —
// about 3% at Thailand's 13-20°N, which on a 15 rai plot is half a rai of phantom difference
// showing up in a cross-check whose whole job is to notice differences.
//
// Antimeridian-crossing rings would break this, which no Thai paddy does.
export function geodesicAreaRai(ring) {
  const pts = openRing(ring)
  if (pts.length < 3) return 0

  let sum = 0
  for (let i = 0; i < pts.length; i++) {
    const [lng1, lat1] = pts[i]
    const [lng2, lat2] = pts[(i + 1) % pts.length]
    sum += (lng2 - lng1) * D2R * (2 + Math.sin(lat1 * D2R) + Math.sin(lat2 * D2R))
  }

  const areaSqM = Math.abs((sum * EARTH_RADIUS_M * EARTH_RADIUS_M) / 2)
  return areaSqM / SQM_PER_RAI
}

// Sign of the cross product of OA x OB — which side of the line OA point B falls on.
function cross(o, a, b) {
  return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
}

// Strictly-crossing test: true only when each segment has the other's endpoints on opposite sides.
// Segments that merely touch at a shared endpoint return false, which is what lets adjacent edges
// of a ring pass without special-casing.
function properlyIntersect(p1, p2, p3, p4) {
  const d1 = cross(p3, p4, p1)
  const d2 = cross(p3, p4, p2)
  const d3 = cross(p1, p2, p3)
  const d4 = cross(p1, p2, p4)
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))
}

// A bow-tie ring is the reason this exists. It passes every other check and hands the area formula
// two lobes of opposite winding, which partially cancel — so it reports a smaller, entirely
// meaningless area with total confidence. Unchecked, that number becomes "evidence".
//
// Collinear overlapping edges are not detected. That needs a different test and describes a shape
// nobody produces by tapping vertices on a map.
export function hasSelfIntersection(ring) {
  const pts = openRing(ring)
  const n = pts.length
  if (n < 4) return false

  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      // Skip adjacent segments, including the wrap-around pair (last, first) which share a vertex.
      if (j === i + 1 || (i === 0 && j === n - 1)) continue
      if (properlyIntersect(pts[i], pts[(i + 1) % n], pts[j], pts[(j + 1) % n])) return true
    }
  }
  return false
}

function isPosition(p) {
  return (
    Array.isArray(p) && p.length >= 2 &&
    Number.isFinite(p[0]) && Number.isFinite(p[1]) &&
    p[0] >= -180 && p[0] <= 180 &&
    p[1] >= -90 && p[1] <= 90
  )
}

// Ray casting. Used to check that the sensor sits inside the field it reports on — see
// validateBoundary's note on why that is a flag and not a rejection.
export function pointInPolygon(point, ring) {
  const pts = openRing(ring)
  if (pts.length < 3) return false
  const [x, y] = point

  let inside = false
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i]
    const [xj, yj] = pts[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

// Signed, deliberately. "12% larger than declared" and "12% smaller" call for different
// conversations with a farmer, and an absolute value throws away which one you are having.
export function compareArea(declaredRai, drawnRai, maxDeviationPct) {
  if (!(declaredRai > 0)) return { deviationPct: null, exceeds: false }
  const deviationPct = ((drawnRai - declaredRai) / declaredRai) * 100
  return { deviationPct, exceeds: Math.abs(deviationPct) > maxDeviationPct }
}

// One entry point for the route, so it stays thin and every rejection message lives here beside
// the check that produces it.
export function validateBoundary(geoJson) {
  if (!geoJson || typeof geoJson !== 'object' || geoJson.type !== 'Polygon') {
    return { ok: false, error: 'ขอบเขตต้องเป็น GeoJSON ชนิด Polygon' }
  }
  const rings = geoJson.coordinates
  if (!Array.isArray(rings) || rings.length !== 1 || !Array.isArray(rings[0])) {
    // Holes are a real GeoJSON feature and a real thing a plot could have, but nothing in the
    // drawing UI can produce one, so accepting them would mean storing shapes no code downstream
    // has been thought through for.
    return { ok: false, error: 'ขอบเขตต้องมีเส้นรอบรูปเดียว ไม่มีรูเจาะ' }
  }

  const ring = rings[0]
  if (!ring.every(isPosition)) {
    return { ok: false, error: 'พิกัดบางจุดไม่ถูกต้อง' }
  }

  const pts = openRing(ring)
  if (pts.length < 3) {
    return { ok: false, error: 'ต้องมีอย่างน้อย 3 มุม' }
  }
  if (hasSelfIntersection(ring)) {
    return { ok: false, error: 'เส้นขอบตัดกันเอง กรุณาแก้ไขรูป' }
  }

  const areaRai = geodesicAreaRai(ring)
  if (areaRai < MIN_AREA_RAI) {
    return { ok: false, error: `พื้นที่เล็กเกินไป (${areaRai.toFixed(2)} ไร่)` }
  }
  if (areaRai > MAX_AREA_RAI) {
    return { ok: false, error: `พื้นที่ใหญ่เกินไป (${areaRai.toFixed(0)} ไร่)` }
  }

  return { ok: true, ring, areaRai }
}
