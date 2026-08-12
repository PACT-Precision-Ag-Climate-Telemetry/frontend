// Semantic meaning behind each key (backend sends these color-key strings directly, e.g.
// `awd.statusColor`, so the keys themselves stay green/yellow/orange/red/gray — but every card
// pulls its badge color AND its background tint from the SAME key here, which is what keeps
// them paired instead of mismatched):
//   green  = success / ปกติ, no action needed
//   yellow = caution / เฝ้าระวัง, approaching a threshold
//   orange = warning / ต้องดำเนินการ, action needed now
//   red    = danger / วิกฤต, most severe
//   gray   = neutral / ไม่ทราบสถานะ, insufficient data
//
// Every value here is used BOTH as a text color on white/on its own tint AND as a solid fill
// behind white text (the AWD status pill), so each one has to clear WCAG AA 4.5:1 in both
// directions. That rules out mid-tone brights: the previous yellow #f59e0b measured 2.15:1
// under white text and 1.94:1 on its own tint, and the previous orange #e65100 measured 3.78:1
// both ways — the two most important status indicators on the dashboard were the two least
// readable things on it, which matters when the screen is being read outdoors in a paddy.
// Darkening keeps the hue (still recognisably ปกติ/เฝ้าระวัง/ต้องดำเนินการ/วิกฤต) and keeps the
// severity ramp ordered by hue rather than by brightness.
export const STATUS_COLOR_MAP = { green: '#1a7a45', yellow: '#a16207', orange: '#b34700', red: '#c0392b', gray: '#5c655f' }
// Yellow's tint moved with it: #fff3cd left the darkened text at 4.48:1, just under the bar.
export const STATUS_BG_MAP = { green: '#e2f5eb', yellow: '#fff8e1', orange: '#fff3e0', red: '#ffebee', gray: '#f0f0f0' }

// The water/forecast accent, in two strengths because the contrast bar differs by role.
// WATER is a data series — a 3px chart stroke, which WCAG treats as a graphical object — and
// stays the lighter sky so the line reads as "water" at a glance against the rain series.
// WATER_STRONG is the same hue at text/button contrast (5.9:1 under white), for anything a
// farmer has to read or tap.
export const WATER = '#0ea5e9'
export const WATER_STRONG = '#0369a1'
