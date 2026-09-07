const BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000/v1'

async function request(method, path, body = null) {
  const options = {
    method,
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include', // send the Better Auth session cookie
  }
  if (body) options.body = JSON.stringify(body)

  let res
  try {
    res = await fetch(`${BASE_URL}${path}`, options)
  } catch {
    throw new Error('ไม่สามารถเชื่อมต่อกับเซิร์ฟเวอร์ได้ กรุณาตรวจสอบการเชื่อมต่อ')
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: res.statusText }))
    throw new Error(err.message || `HTTP ${res.status}`)
  }
  // 204 has no body, so res.json() would throw on a call that in fact succeeded. DELETE
  // /pump-events is the first such route; without this the undo would report failure every time
  // it worked.
  if (res.status === 204) return null
  const json = await res.json()
  return 'data' in json ? json.data : json
}

// Plots
export const createPlot = (data) => request('POST', '/user/plots', data)
export const getPlots = () => request('GET', '/user/plots')
export const getCreditEstimate = (plotId) => request('GET', `/user/plots/${plotId}/credit-estimate`)
export const confirmPlot = (plotId, data) => request('POST', `/user/plots/${plotId}/confirm`, data)
export const getDashboard = (plotId) => request('GET', `/user/plots/${plotId}/dashboard`)
export const getAwdCycles = (plotId) => request('GET', `/user/plots/${plotId}/awd-cycles`)
export const getLiveTelemetry = (plotId) => request('GET', `/user/plots/${plotId}/live-telemetry`)
// No amount — the forecast only needs WHEN the field stopped drying on its own. `occurredAt` is
// omitted for "I pumped today" and supplied when confirming a rise the system already detected.
export const logPumpEvent = (plotId, occurredAt = null) =>
  request('POST', `/user/plots/${plotId}/pump-events`, occurredAt ? { occurredAt } : { })
// Undo. Logging a pump makes the forecast drop every chart day before it, which can leave fewer
// than the three it needs — recoverable only through here.
export const deletePumpEvent = (plotId, eventId) =>
  request('DELETE', `/user/plots/${plotId}/pump-events/${eventId}`)

// The farmer's outline of the field. The server recomputes the area from this geometry and returns
// it — the response, not the request, is what carries the figure anyone should read.
export const savePlotBoundary = (plotId, geoJson) =>
  request('PUT', `/user/plots/${plotId}/boundary`, { geoJson })
export const clearPlotBoundary = (plotId) =>
  request('DELETE', `/user/plots/${plotId}/boundary`)

// Seasons & milestones
export const getMilestones = (seasonId) => request('GET', `/user/seasons/${seasonId}/milestones`)
export const recordMilestone = (seasonId, data) =>
  request('POST', `/user/seasons/${seasonId}/milestones/record`, data)

// Devices (teammate's API, reused as-is)
export const getDevices = () => request('GET', '/user/devices')

// Admin (teammate's API, reused as-is)
export const adminListFarmers = () => request('GET', '/admin/users')
export const adminListDevices = () => request('GET', '/admin/devices')
export const adminListTelemetry = (skip = 0, limit = 50, deviceId = null) => {
  let q = `?skip=${skip}&limit=${limit}`
  if (deviceId) q += `&deviceId=${deviceId}`
  return request('GET', `/admin/telemetry${q}`)
}
export const adminGetThresholds = () => request('GET', '/admin/thresholds')
export const adminUpdateThresholds = (data) => request('PUT', '/admin/thresholds', data)
