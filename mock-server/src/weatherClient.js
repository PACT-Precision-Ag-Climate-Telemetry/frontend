const CACHE_TTL_MS = 6 * 60 * 60 * 1000
const NEGATIVE_CACHE_TTL_MS = 10 * 60 * 1000
const FETCH_TIMEOUT_MS = 5000

const cache = new Map()
const inFlight = new Map()

export function buildWeatherUrl(latitude, longitude) {
  return (
    `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}` +
    `&daily=precipitation_sum,temperature_2m_mean&past_days=7&forecast_days=4&timezone=UTC`
  )
}

export function buildHistoricalWeatherUrl(latitude, longitude, startDate, endDate) {
  return (
    `https://archive-api.open-meteo.com/v1/archive?latitude=${latitude}&longitude=${longitude}` +
    `&start_date=${startDate}&end_date=${endDate}` +
    `&daily=precipitation_sum,temperature_2m_mean&timezone=UTC`
  )
}

export async function getDailyWeather({ latitude, longitude, startDate, endDate }) {
  const todayDateStr = new Date().toISOString().slice(0, 10)
  const dateRange = startDate && endDate ? `${startDate}:${endDate}` : 'rolling'
  const cacheKey = `${latitude.toFixed(2)},${longitude.toFixed(2)}:${dateRange}:${todayDateStr}`

  const cached = cache.get(cacheKey)
  if (cached) {
    const ttl = cached.data === null ? NEGATIVE_CACHE_TTL_MS : CACHE_TTL_MS
    if (Date.now() - cached.fetchedAt < ttl) return cached.data
  }

  const existing = inFlight.get(cacheKey)
  if (existing) return existing

  const promise = (async () => {
    const url = startDate && endDate
      ? buildHistoricalWeatherUrl(latitude, longitude, startDate, endDate)
      : buildWeatherUrl(latitude, longitude)

    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)

    try {
      const res = await fetch(url, { signal: controller.signal })
      if (!res.ok) throw new Error(`Open-Meteo returned ${res.status}`)
      const json = await res.json()
      const data = {
        time: json.daily.time,
        precipitationSum: json.daily.precipitation_sum,
        temperatureMean: json.daily.temperature_2m_mean,
      }
      cache.set(cacheKey, { data, fetchedAt: Date.now() })
      return data
    } catch (e) {
      console.warn('[weatherClient] Open-Meteo fetch failed:', e.message)
      cache.set(cacheKey, { data: null, fetchedAt: Date.now() })
      return null
    } finally {
      clearTimeout(timeoutId)
      inFlight.delete(cacheKey)
    }
  })()

  inFlight.set(cacheKey, promise)
  return promise
}
