import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import {
  geodesicAreaRai, hasSelfIntersection, pointInPolygon, compareArea, validateBoundary,
  MIN_AREA_RAI, MAX_AREA_RAI,
} from './boundary.js'

// All rings below are [lng, lat] — GeoJSON order. See boundary.js's header note.

// A degree of latitude is ~111.32 km everywhere; a degree of longitude is that times cos(lat).
// Building test squares from these keeps the expected areas checkable by hand.
const M_PER_DEG_LAT = 111320
function squareAround(lng, lat, sideMeters) {
  const dLat = sideMeters / 2 / M_PER_DEG_LAT
  const dLng = sideMeters / 2 / (M_PER_DEG_LAT * Math.cos(lat * (Math.PI / 180)))
  return [
    [lng - dLng, lat - dLat],
    [lng + dLng, lat - dLat],
    [lng + dLng, lat + dLat],
    [lng - dLng, lat + dLat],
    [lng - dLng, lat - dLat],
  ]
}

describe('geodesicAreaRai', () => {
  test('a 1 km square on the equator is 1,000,000 m² = 625 rai', () => {
    const area = geodesicAreaRai(squareAround(100, 0, 1000))
    assert.ok(Math.abs(area - 625) < 1, `expected ~625 rai, got ${area}`)
  })

  test('holds at Thai latitudes, where a planar shoelace would under-report', () => {
    // 13.75°N is the Bangkok centre the map falls back to. cos(13.75°) ≈ 0.971, so a formula that
    // ignored the projection would land near 607 rai instead of 625 — this asserts it does not.
    const area = geodesicAreaRai(squareAround(100.5, 13.75, 1000))
    assert.ok(Math.abs(area - 625) < 1, `expected ~625 rai, got ${area}`)
  })

  test('accepts an unclosed ring identically to a closed one', () => {
    const closed = squareAround(100.5, 13.75, 400)
    const open = closed.slice(0, -1)
    assert.ok(Math.abs(geodesicAreaRai(closed) - geodesicAreaRai(open)) < 1e-9)
  })

  test('winding direction does not change the magnitude', () => {
    const ring = squareAround(100.5, 13.75, 400)
    const reversed = [...ring].reverse()
    assert.ok(Math.abs(geodesicAreaRai(ring) - geodesicAreaRai(reversed)) < 1e-9)
  })

  test('degenerate rings are zero, not NaN', () => {
    assert.equal(geodesicAreaRai([]), 0)
    assert.equal(geodesicAreaRai([[100, 13]]), 0)
    assert.equal(geodesicAreaRai([[100, 13], [100.1, 13]]), 0)
  })
})

describe('hasSelfIntersection', () => {
  test('a simple square does not self-intersect', () => {
    assert.equal(hasSelfIntersection(squareAround(100.5, 13.75, 400)), false)
  })

  test('catches a bow-tie', () => {
    // Swapping two adjacent corners of a square crosses the shape through its own middle.
    const bowtie = [[0, 0], [1, 1], [1, 0], [0, 1], [0, 0]]
    assert.equal(hasSelfIntersection(bowtie), true)
  })

  test('adjacent edges sharing a vertex are not an intersection', () => {
    // A concave L — every consecutive pair of edges touches, none crosses.
    const ell = [[0, 0], [2, 0], [2, 1], [1, 1], [1, 2], [0, 2], [0, 0]]
    assert.equal(hasSelfIntersection(ell), false)
  })

  test('the closing edge is not counted against the first edge', () => {
    const triangle = [[0, 0], [1, 0], [0.5, 1], [0, 0]]
    assert.equal(hasSelfIntersection(triangle), false)
  })
})

describe('pointInPolygon', () => {
  const square = [[0, 0], [4, 0], [4, 4], [0, 4], [0, 0]]

  test('a point in the middle is inside', () => {
    assert.equal(pointInPolygon([2, 2], square), true)
  })

  test('a point beyond every edge is outside', () => {
    assert.equal(pointInPolygon([5, 2], square), false)
    assert.equal(pointInPolygon([-1, 2], square), false)
    assert.equal(pointInPolygon([2, 5], square), false)
    assert.equal(pointInPolygon([2, -1], square), false)
  })

  test('a point level with a vertex but outside the shape stays outside', () => {
    // The classic ray-casting trap: the ray passes exactly through y=4, the top edge's latitude.
    assert.equal(pointInPolygon([6, 4], square), false)
  })

  test('a concave shape excludes the notch', () => {
    const ell = [[0, 0], [4, 0], [4, 2], [2, 2], [2, 4], [0, 4], [0, 0]]
    assert.equal(pointInPolygon([1, 1], ell), true)
    assert.equal(pointInPolygon([3, 3], ell), false)
  })

  test('a ring with fewer than 3 vertices contains nothing', () => {
    assert.equal(pointInPolygon([0, 0], [[0, 0], [1, 1]]), false)
  })
})

describe('compareArea', () => {
  test('reports the signed difference against the declared figure', () => {
    assert.equal(compareArea(10, 11, 10).deviationPct, 10)
    assert.equal(compareArea(10, 9, 10).deviationPct, -10)
  })

  test('exceeds only past the threshold, not at it', () => {
    assert.equal(compareArea(10, 11, 10).exceeds, false)
    assert.equal(compareArea(10, 11.1, 10).exceeds, true)
  })

  test('a shortfall past the threshold counts too', () => {
    assert.equal(compareArea(10, 8.5, 10).exceeds, true)
  })

  test('a missing or zero declared area yields no comparison rather than a divide by zero', () => {
    assert.deepEqual(compareArea(0, 12, 10), { deviationPct: null, exceeds: false })
    assert.deepEqual(compareArea(null, 12, 10), { deviationPct: null, exceeds: false })
  })
})

describe('validateBoundary', () => {
  const polygon = (ring) => ({ type: 'Polygon', coordinates: [ring] })
  const goodRing = squareAround(100.5, 13.75, 400) // ~16 rai

  test('accepts a plausible paddy and returns its area', () => {
    const result = validateBoundary(polygon(goodRing))
    assert.equal(result.ok, true)
    assert.ok(result.areaRai > MIN_AREA_RAI && result.areaRai < MAX_AREA_RAI)
    assert.ok(Math.abs(result.areaRai - 100) < 1, `expected ~100 rai, got ${result.areaRai}`)
  })

  test('rejects anything that is not a Polygon', () => {
    assert.equal(validateBoundary(null).ok, false)
    assert.equal(validateBoundary({ type: 'Point', coordinates: [100, 13] }).ok, false)
    assert.equal(validateBoundary({ type: 'Polygon' }).ok, false)
  })

  test('rejects a polygon with holes', () => {
    const withHole = { type: 'Polygon', coordinates: [goodRing, squareAround(100.5, 13.75, 100)] }
    assert.equal(validateBoundary(withHole).ok, false)
  })

  test('rejects out-of-range coordinates', () => {
    assert.equal(validateBoundary(polygon([[200, 13], [201, 13], [201, 14], [200, 13]])).ok, false)
    assert.equal(validateBoundary(polygon([[100, 95], [101, 95], [101, 96], [100, 95]])).ok, false)
  })

  test('rejects a ring with fewer than 3 distinct vertices', () => {
    assert.equal(validateBoundary(polygon([[100, 13], [100.1, 13], [100, 13]])).ok, false)
  })

  test('rejects a self-intersecting ring', () => {
    const bowtie = [[100.5, 13.75], [100.51, 13.76], [100.51, 13.75], [100.5, 13.76], [100.5, 13.75]]
    const result = validateBoundary(polygon(bowtie))
    assert.equal(result.ok, false)
    assert.match(result.error, /ตัดกันเอง/)
  })

  test('rejects a mis-tap too small to be a plot', () => {
    const tiny = squareAround(100.5, 13.75, 5) // 25 m² ≈ 0.016 rai
    assert.equal(validateBoundary(polygon(tiny)).ok, false)
  })

  test('rejects an area no single sensor can speak for', () => {
    const huge = squareAround(100.5, 13.75, 20000) // 400 km² ≈ 250,000 rai
    assert.equal(validateBoundary(polygon(huge)).ok, false)
  })
})
