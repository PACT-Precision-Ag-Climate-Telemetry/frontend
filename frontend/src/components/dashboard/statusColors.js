// Semantic meaning behind each key (backend sends these color-key strings directly, e.g.
// `awd.statusColor`, so the keys themselves stay green/yellow/orange/red/gray — but every card
// pulls its badge color AND its background tint from the SAME key here, which is what keeps
// them paired instead of mismatched):
//   green  = success / ปกติ, no action needed
//   yellow = caution / เฝ้าระวัง, approaching a threshold
//   orange = warning / ต้องดำเนินการ, action needed now
//   red    = danger / วิกฤต, most severe
//   gray   = neutral / ไม่ทราบสถานะ, insufficient data
export const STATUS_COLOR_MAP = { green: '#1a7a45', yellow: '#f59e0b', orange: '#e65100', red: '#c0392b', gray: '#707973' }
export const STATUS_BG_MAP = { green: '#e2f5eb', yellow: '#fff3cd', orange: '#fff3e0', red: '#ffebee', gray: '#f0f0f0' }
