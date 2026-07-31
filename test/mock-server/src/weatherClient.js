// test/mock-server/src/weatherClient.js
const CACHE_TTL_MS = 6 * 60 * 60 * 1000
const FETCH_TIMEOUT_MS = 5000

const cache = new Map()

export async function getDailyWeather({ latitude, longitude }) {
  const todayDateStr = new Date().toISOString().slice(0, 10)
  const cacheKey = `${latitude.toFixed(2)},${longitude.toFixed(2)}:${todayDateStr}`
  const cached = cache.get(cacheKey)
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.data
  }

  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}` +
    `&daily=precipitation_sum,temperature_2m_mean&past_days=7&forecast_days=0&timezone=Asia%2FBangkok`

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
    return null
  } finally {
    clearTimeout(timeoutId)
  }
}
