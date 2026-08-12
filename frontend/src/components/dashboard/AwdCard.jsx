import { STATUS_COLOR_MAP, WATER, WATER_STRONG } from './statusColors.js'

// Three named bands rather than two hairlines on a bare track. The scale runs wet-to-dry, left to
// right, and the whole product is about getting the level into the rightmost band and keeping it
// there — a farmer should be able to see which band they are in without decoding two 2px ticks.
//
// `fill` tints the band (a graphical object) and `ink` writes its name (text). The three inks are
// fixed but the card's background is whichever of five status tints applies, so each ink has to
// clear 4.5:1 against all five — fifteen combinations, and a check run on one status colour only
// ever exercises three of them. Two needed their own ink:
//   water   #0ea5e9 measured 2.61:1 as a label — WATER_STRONG exists for exactly this
//   drying  #a16207 measured 4.49:1 on the ORANGE tint, which is the status this card wears
//           whenever the level is above the soil surface. #8a5306 clears every tint at 5.7:1+.
const DRYING_INK = '#8a5306'
const ZONES = [
  { key: 'flooded', label: 'น้ำขัง', fill: WATER, ink: WATER_STRONG },
  { key: 'drying', label: 'กำลังแห้ง', fill: STATUS_COLOR_MAP.yellow, ink: DRYING_INK },
  { key: 'awd', label: 'โซน AWD', fill: STATUS_COLOR_MAP.green, ink: STATUS_COLOR_MAP.green },
]

export default function AwdCard({ awd, thresholds, statusColor, statusBg, statusBorder }) {
  const wl = awd.water_level_cm
  const { flood_max, soil_surface, awd_target, critical_dry } = thresholds
  const rangeMin = critical_dry
  const rangeMax = flood_max
  const rangeSpan = rangeMax - rangeMin

  const posOf = (v) => Math.max(0, Math.min(100, ((rangeMax - v) / rangeSpan) * 100))
  const pct = posOf(wl)
  const marker0Pct = posOf(soil_surface)
  const markerAwdPct = posOf(awd_target)
  // Left edge and width of each band, in the same left-to-right (wet-to-dry) order as ZONES.
  const bands = [
    { left: 0, width: marker0Pct },
    { left: marker0Pct, width: markerAwdPct - marker0Pct },
    { left: markerAwdPct, width: 100 - markerAwdPct },
  ]

  return (
    // h-full + flex column so this card can be stretched to match the credit card beside it
    // without the slack pooling into one dead gap: the heading stays at the top, the scale stays
    // at the bottom, and the reading in between centres itself in whatever height the row settles
    // at — which is how a gauge reads anyway.
    <div className="rounded-3xl p-5 mb-2.5 md:mb-0 h-full flex flex-col" style={{ background: statusBg, border: `2px solid ${statusBorder}`, boxShadow: `0 4px 20px ${statusBorder}20` }}>
      {/* The Thai gloss rides along with the acronym rather than living in a help page. This is
          the screen a farmer opens every day, and "AWD" appeared on it eleven times with nothing
          anywhere saying what it stands for. "เปียกสลับแห้ง" is the same wording
          AwdCycleHistory's category labels already use.
          The heading spans the card instead of sharing its row with the status pill — the two
          together no longer fit on one line, and letting the heading wrap beside the pill pushed
          them into each other. */}
      <div className="text-xs font-extrabold tracking-[0.06em] mb-2 shrink-0" style={{ color: statusColor }}>
        ระดับน้ำ AWD <span className="font-bold opacity-90">(เปียกสลับแห้ง)</span>
      </div>

      <div className="flex-1 flex flex-col justify-center min-h-0 py-1">
        <div className="flex justify-between items-start gap-2">
          <div>
            <div className="flex items-baseline gap-1.5">
              <div className="text-4xl md:text-5xl font-extrabold text-primary leading-none">{wl.toFixed(1)}</div>
              <div className="text-md font-bold text-on-surf-var">ซม.</div>
            </div>
            {/* "ถึงเกณฑ์ AWD" dropped from this line: the scale below labels that boundary by
                name, directly under the tick it marks. */}
            {awd.distance_to_awd_threshold_cm != null && (
              <div className="text-2xs text-on-surf-var mt-1">
                อีก {awd.distance_to_awd_threshold_cm.toFixed(1)} ซม.
              </div>
            )}
          </div>
          <div className="rounded-2xl px-4 py-1.5 shrink-0 max-w-[48%] text-right" style={{ backgroundColor: statusColor }}>
            <div className="text-sm font-extrabold text-white">{awd.status_label}</div>
          </div>
        </div>
      </div>

      <div className="shrink-0 mt-3">
        {/* Band names sit above the track they describe, each centred over its own band and
            hidden when the band is too narrow to hold a word. */}
        <div className="relative h-4 mb-1">
          {ZONES.map((z, i) => bands[i].width > 16 && (
            <div
              key={z.key}
              className="absolute text-2xs font-bold text-center truncate px-0.5"
              style={{ left: `${bands[i].left}%`, width: `${bands[i].width}%`, color: z.ink }}
            >
              {z.label}
            </div>
          ))}
        </div>

        {/* White base, not the surf-var track this used to sit on. The card's own background is
            whichever status tint applies (five of them), so a band tinted over that base landed
            muddy against the yellow one and invisible against the green. Over white the three
            bands read the same way on every status. */}
        <div className="relative h-3.5 rounded-[7px] overflow-hidden bg-white border border-black/5">
          {ZONES.map((z, i) => (
            <div
              key={z.key}
              className="absolute inset-y-0"
              style={{ left: `${bands[i].left}%`, width: `${bands[i].width}%`, backgroundColor: z.fill, opacity: 0.45 }}
            />
          ))}
          {/* Ink, not statusColor. The marker's only job is to say where the level is, and drawing
              it in the status colour made it the same hue as the band it usually sits in — a
              mustard marker on the mustard "กำลังแห้ง" band. Status is already carried by the
              pill, the border and the card's own tint; position needs to be the darkest thing on
              the track whatever the status is. */}
          <div
            className="absolute inset-y-0 rounded-[2px]"
            style={{ left: `${pct}%`, transform: 'translateX(-50%)', width: '5px', backgroundColor: '#151c22', boxShadow: '0 0 0 2px white' }}
          />
        </div>

        {/* The two boundaries a farmer acts on, pinned under the exact positions they mark rather
            than flushed to the card's edges — flushing put "ผิวดิน (0)" nowhere near the tick it
            named. */}
        <div className="relative h-4 mt-1">
          <div
            className="absolute text-2xs font-semibold whitespace-nowrap -translate-x-1/2"
            style={{ left: `${marker0Pct}%`, color: STATUS_COLOR_MAP.gray }}
          >
            ผิวดิน ({soil_surface})
          </div>
          <div
            className="absolute text-2xs font-semibold whitespace-nowrap -translate-x-1/2"
            style={{ left: `${markerAwdPct}%`, color: STATUS_COLOR_MAP.red }}
          >
            เกณฑ์ AWD ({awd_target})
          </div>
        </div>

        {awd.water_level_data_quality === 'unconfirmed' && (
          <div className="text-2xs text-on-surf-var mt-2 flex items-center gap-1">
            <span>⚠</span>
            <span>ข้อมูลระดับน้ำยังไม่ยืนยัน</span>
          </div>
        )}
      </div>
    </div>
  )
}
