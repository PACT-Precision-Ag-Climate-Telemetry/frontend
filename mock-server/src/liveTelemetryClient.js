const DEFAULT_TIMEOUT_MS = 5000

export class LiveTelemetryError extends Error {
  constructor(message, status) {
    super(message)
    this.name = 'LiveTelemetryError'
    this.status = status
  }
}

export async function fetchLatestTelemetry({
  deviceId,
  baseUrl = process.env.PACT_TELEMETRY_API_BASE_URL,
  token = process.env.PACT_TELEMETRY_API_TOKEN,
  fetchImpl = fetch,
  timeoutMs = DEFAULT_TIMEOUT_MS,
}) {
  if (!baseUrl || !token) {
    throw new LiveTelemetryError('Live telemetry is not configured', 503)
  }

  let url
  try {
    url = new URL(
      `/telemetry/devices/${encodeURIComponent(deviceId)}`,
      `${baseUrl.replace(/\/$/, '')}/`,
    )
  } catch {
    throw new LiveTelemetryError('Live telemetry is not configured', 503)
  }
  url.searchParams.set('limit', '1')

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetchImpl(url, {
      headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
      signal: controller.signal,
    })
    if (!response.ok) {
      throw new LiveTelemetryError('Live telemetry upstream request failed', 502)
    }

    const body = await response.json()
    if (!Array.isArray(body.readings) || !body.readings[0]) {
      throw new LiveTelemetryError('Live telemetry reading is unavailable', 502)
    }
    return { deviceId: body.deviceId ?? deviceId, reading: body.readings[0] }
  } catch (error) {
    if (error instanceof LiveTelemetryError) throw error
    throw new LiveTelemetryError('Live telemetry upstream request failed', 502)
  } finally {
    clearTimeout(timer)
  }
}
