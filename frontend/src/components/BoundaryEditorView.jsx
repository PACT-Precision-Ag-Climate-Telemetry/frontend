import { useState, useMemo, useRef, useCallback } from 'react'
import { MapContainer, TileLayer, Polygon, Polyline, Marker, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { SATELLITE_URL, LABELS_URL, SATELLITE_ATTRIBUTION, MAX_ZOOM, MAX_NATIVE_ZOOM } from './mapTiles.js'
import { areaRaiOf, toGeoJsonPolygon, toLatLngs } from './geoArea.js'
import { STATUS_COLOR_MAP, STATUS_BG_MAP, WATER_STRONG } from './dashboard/statusColors.js'

// Hand-rolled rather than leaflet-draw or geoman. Those are about 250 kB, arriving right after this
// project cut 68 kB out of its bundle; they present an English icon toolbar that matches nothing
// else here; and their vertex handles are around 10px, against the 44px every other control in
// this app honours. The interaction needed is narrow enough to own outright.

// The app's touch target. On a phone held in a field this is the difference between placing a
// corner and placing a corner somewhere else.
const HIT = 44

// Vertices carry an id rather than being addressed by index. Inserting and deleting mid-ring
// reorders everything after the change, and index keys would let React hand a dragging marker the
// position of its neighbour — a bug that only shows up while a finger is already down.
let seq = 0
const nextId = () => `v${seq++}`

const iconCache = new Map()
function vertexIcon(label, closeable) {
  const key = `${label}:${closeable}`
  if (iconCache.has(key)) return iconCache.get(key)
  // Green on the first vertex once the ring can be closed: the tap that finishes the shape has to
  // look different from the taps that extend it, or nobody finds it.
  const ink = closeable ? STATUS_COLOR_MAP.green : WATER_STRONG
  const icon = L.divIcon({
    className: '',
    iconSize: [HIT, HIT],
    iconAnchor: [HIT / 2, HIT / 2],
    html: `<div style="width:${HIT}px;height:${HIT}px;display:flex;align-items:center;justify-content:center">
      <div style="width:24px;height:24px;border-radius:50%;background:#fff;border:3px solid ${ink};
        box-shadow:0 1px 5px rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;
        font:800 11px/1 system-ui,sans-serif;color:${ink}">${label}</div></div>`,
  })
  iconCache.set(key, icon)
  return icon
}

const MID_ICON = L.divIcon({
  className: '',
  iconSize: [HIT, HIT],
  iconAnchor: [HIT / 2, HIT / 2],
  html: `<div style="width:${HIT}px;height:${HIT}px;display:flex;align-items:center;justify-content:center">
    <div style="width:18px;height:18px;border-radius:50%;background:rgba(255,255,255,.9);
      border:2px dashed ${WATER_STRONG};display:flex;align-items:center;justify-content:center;
      font:800 12px/1 system-ui,sans-serif;color:${WATER_STRONG}">+</div></div>`,
})

function MapClicks({ enabled, onAdd }) {
  useMapEvents({
    click(e) {
      if (enabled) onAdd(e.latlng.lat, e.latlng.lng)
    },
  })
  return null
}

export default function BoundaryEditorView({
  initialGeoJson = null,
  center,
  zoom = 17,
  declaredAreaRai,
  maxDeviationPct,
  onSave,
  onClear,
}) {
  const [vertices, setVertices] = useState(() =>
    initialGeoJson ? toLatLngs(initialGeoJson).map(([lat, lng]) => ({ id: nextId(), lat, lng })) : [])
  const [closed, setClosed] = useState(Boolean(initialGeoJson))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [confirmingClear, setConfirmingClear] = useState(false)
  const clearTimer = useRef(null)

  const latLngs = useMemo(() => vertices.map((v) => [v.lat, v.lng]), [vertices])
  const areaRai = useMemo(() => areaRaiOf(latLngs), [latLngs])
  const canClose = !closed && vertices.length >= 3

  const addVertex = useCallback((lat, lng) => {
    setError(null)
    setVertices((vs) => [...vs, { id: nextId(), lat, lng }])
  }, [])

  const moveVertex = useCallback((id, latlng) => {
    setVertices((vs) => vs.map((v) => (v.id === id ? { ...v, lat: latlng.lat, lng: latlng.lng } : v)))
  }, [])

  const insertAfter = useCallback((id, lat, lng) => {
    setVertices((vs) => {
      const i = vs.findIndex((v) => v.id === id)
      if (i < 0) return vs
      return [...vs.slice(0, i + 1), { id: nextId(), lat, lng }, ...vs.slice(i + 1)]
    })
  }, [])

  // Refused rather than allowed below three: two vertices are a line, and a farmer who long-pressed
  // one corner too many would be left with a shape that cannot be saved and no obvious way back.
  const deleteVertex = useCallback((id) => {
    setVertices((vs) => (vs.length <= 3 ? vs : vs.filter((v) => v.id !== id)))
  }, [])

  const undo = () => setVertices((vs) => vs.slice(0, -1))

  const restart = () => {
    setVertices([])
    setClosed(false)
    setError(null)
  }

  async function run(fn) {
    setBusy(true)
    setError(null)
    try {
      await fn()
    } catch (e) {
      // The server owns validation — self-intersection, vertex count, size limits — and its
      // messages are already written in Thai for a farmer. Restating them here would mean a second
      // copy of the rules to keep in step with the first.
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  // Two taps, not a browser confirm dialog: a modal blocks the page and reads as a system error.
  // The button becomes its own confirmation and forgets after a few seconds.
  function handleClear() {
    if (!confirmingClear) {
      setConfirmingClear(true)
      clearTimer.current = setTimeout(() => setConfirmingClear(false), 4000)
      return
    }
    clearTimeout(clearTimer.current)
    setConfirmingClear(false)
    run(async () => {
      await onClear()
      restart()
    })
  }

  const midpoints = useMemo(() => {
    if (!closed || vertices.length < 3) return []
    return vertices.map((v, i) => {
      const n = vertices[(i + 1) % vertices.length]
      return { afterId: v.id, lat: (v.lat + n.lat) / 2, lng: (v.lng + n.lng) / 2 }
    })
  }, [vertices, closed])

  // Draft only. The figure that gets stored and compared is the one the server computes from the
  // geometry it receives — this exists so the number moves while the finger does.
  const deviationPct = declaredAreaRai > 0 && areaRai > 0
    ? ((areaRai - declaredAreaRai) / declaredAreaRai) * 100
    : null
  const exceeds = deviationPct != null && Math.abs(deviationPct) > maxDeviationPct

  return (
    <div>
      <div className="rounded-2xl overflow-hidden border-[1.5px] border-surf-var h-[420px] md:h-[520px]">
        <MapContainer center={center} zoom={zoom} maxZoom={MAX_ZOOM} style={{ height: '100%', width: '100%' }}>
          <TileLayer attribution={SATELLITE_ATTRIBUTION} url={SATELLITE_URL} maxZoom={MAX_ZOOM} maxNativeZoom={MAX_NATIVE_ZOOM} />
          <TileLayer url={LABELS_URL} maxZoom={MAX_ZOOM} maxNativeZoom={MAX_NATIVE_ZOOM} />
          <MapClicks enabled={!closed} onAdd={addVertex} />

          {/* White casing over a translucent fill — the standard way to keep a boundary legible on
              imagery, where a coloured line disappears into whatever it happens to cross. */}
          {closed && vertices.length >= 3 && (
            <Polygon positions={latLngs} pathOptions={{ color: '#f8fafc', weight: 4, fillColor: WATER_STRONG, fillOpacity: 0.25 }} />
          )}
          {!closed && vertices.length >= 2 && (
            <Polyline positions={latLngs} pathOptions={{ color: '#f8fafc', weight: 4, dashArray: '7 7' }} />
          )}

          {vertices.map((v, i) => (
            <Marker
              key={v.id}
              position={[v.lat, v.lng]}
              draggable
              icon={vertexIcon(i + 1, canClose && i === 0)}
              eventHandlers={{
                drag: (e) => moveVertex(v.id, e.target.getLatLng()),
                click: (e) => {
                  L.DomEvent.stopPropagation(e.originalEvent)
                  if (canClose && i === 0) setClosed(true)
                },
                // Leaflet raises contextmenu for a long press on touch and a right-click on
                // desktop, so one handler covers both without a custom gesture timer.
                contextmenu: (e) => {
                  L.DomEvent.stopPropagation(e.originalEvent)
                  if (closed) deleteVertex(v.id)
                },
              }}
            />
          ))}

          {midpoints.map((m) => (
            <Marker
              key={`mid-${m.afterId}`}
              position={[m.lat, m.lng]}
              icon={MID_ICON}
              eventHandlers={{
                click: (e) => {
                  L.DomEvent.stopPropagation(e.originalEvent)
                  insertAfter(m.afterId, m.lat, m.lng)
                },
              }}
            />
          ))}
        </MapContainer>
      </div>

      <Controls
        vertexCount={vertices.length}
        closed={closed}
        canClose={canClose}
        areaRai={areaRai}
        declaredAreaRai={declaredAreaRai}
        deviationPct={deviationPct}
        exceeds={exceeds}
        busy={busy}
        error={error}
        hasSaved={Boolean(initialGeoJson)}
        confirmingClear={confirmingClear}
        onClose={() => setClosed(true)}
        onUndo={undo}
        onRestart={restart}
        onClear={handleClear}
        onSave={() => run(() => onSave(toGeoJsonPolygon(latLngs)))}
      />
    </div>
  )
}

function Controls({
  vertexCount, closed, canClose, areaRai, declaredAreaRai, deviationPct, exceeds,
  busy, error, hasSaved, confirmingClear, onClose, onUndo, onRestart, onClear, onSave,
}) {
  return (
    <div className="mt-3">
      {!closed && (
        <div className="text-sm text-on-surf-var mb-2">
          {vertexCount === 0 && 'แตะบนแผนที่ที่มุมแรกของแปลง'}
          {vertexCount === 1 && 'แตะมุมถัดไป'}
          {vertexCount === 2 && 'อีกอย่างน้อย 1 มุม'}
          {vertexCount >= 3 && 'แตะมุมต่อ หรือกดปิดรูปเมื่อครบ'}
        </div>
      )}

      {closed && (
        <div className="text-sm text-on-surf-var mb-2">ลากหมุดเพื่อปรับ · แตะ + เพื่อเพิ่มมุม · กดค้างที่หมุดเพื่อลบ</div>
      )}

      {areaRai > 0 && (
        <div className="flex items-baseline gap-2 mb-2">
          <span className="text-2xl font-extrabold text-primary tabular-nums leading-none">{areaRai.toFixed(2)}</span>
          <span className="text-2xs text-on-surf-var">ไร่จากรูปที่วาด</span>
          {/* Labelled a draft on purpose. The stored figure is the server's, computed from the
              geometry it receives — never this one. */}
          {!closed && <span className="text-2xs text-on-surf-var opacity-70">· ร่าง</span>}
        </div>
      )}

      {closed && deviationPct != null && (
        <div
          className="inline-flex items-center rounded-2xl px-3 py-1.5 mb-2 text-2xs font-extrabold"
          style={{
            color: exceeds ? STATUS_COLOR_MAP.orange : STATUS_COLOR_MAP.green,
            background: exceeds ? STATUS_BG_MAP.orange : STATUS_BG_MAP.green,
          }}
        >
          {exceeds
            ? `ต่างจากที่กรอกไว้ ${declaredAreaRai} ไร่ อยู่ ${deviationPct > 0 ? '+' : ''}${deviationPct.toFixed(0)}%`
            : `ใกล้เคียงกับที่กรอกไว้ ${declaredAreaRai} ไร่`}
        </div>
      )}

      {error && <div className="text-sm text-error mb-2">{error}</div>}

      <div className="flex flex-wrap gap-2">
        {!closed && canClose && (
          <button onClick={onClose} className="flex-1 min-w-[140px] min-h-[44px] rounded-2xl font-extrabold text-white px-4" style={{ background: WATER_STRONG }}>
            ปิดรูป
          </button>
        )}
        {!closed && vertexCount > 0 && (
          <button onClick={onUndo} className="min-h-[44px] px-4 rounded-2xl font-bold text-primary border-[1.5px] border-surf-var">
            ย้อนกลับ 1 จุด
          </button>
        )}
        {closed && (
          <button onClick={onSave} disabled={busy} className="flex-1 min-w-[140px] min-h-[44px] rounded-2xl font-extrabold text-white px-4 disabled:opacity-60" style={{ background: WATER_STRONG }}>
            {busy ? 'กำลังบันทึก...' : 'บันทึกขอบเขต'}
          </button>
        )}
        {closed && (
          <button onClick={onRestart} className="min-h-[44px] px-4 rounded-2xl font-bold text-primary border-[1.5px] border-surf-var">
            วาดใหม่
          </button>
        )}
        {hasSaved && (
          <button
            onClick={onClear}
            disabled={busy}
            className="min-h-[44px] px-4 rounded-2xl font-bold border-[1.5px]"
            style={{
              color: confirmingClear ? STATUS_COLOR_MAP.red : undefined,
              borderColor: confirmingClear ? STATUS_COLOR_MAP.red : undefined,
            }}
          >
            {confirmingClear ? 'กดอีกครั้งเพื่อลบ' : 'ลบขอบเขต'}
          </button>
        )}
      </div>
    </div>
  )
}
