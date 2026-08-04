import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { mergeAndAnalyzeClimate, pastOnlyWeather } from './climate.js'

function weather(time, precip, temp) {
  return { time, precipitationSum: precip, temperatureMean: temp }
}

// Builds an ISO date string `offset` days from today (UTC), so these fixtures aren't tied to a
// fixed calendar date — negative offsets are past days, 0 is today, positive offsets are future.
const isoDaysFromToday = (offset) => {
  const d = new Date()
  d.setUTCDate(d.getUTCDate() + offset)
  return d.toISOString().slice(0, 10)
}

describe('mergeAndAnalyzeClimate', () => {
  test('null dailyWeather -> dataAvailable false', () => {
    const result = mergeAndAnalyzeClimate([{ label: '07-25', waterLevelCm: 5 }], null)
    assert.equal(result.dataAvailable, false)
  })

  test('falling trend + near-zero rain -> dry_period_decline', () => {
    const chartDays = [
      { label: '07-25', waterLevelCm: 8.1 },
      { label: '07-26', waterLevelCm: 6.5 },
      { label: '07-27', waterLevelCm: 5.0 },
      { label: '07-28', waterLevelCm: 3.2 },
    ]
    const dailyWeather = weather(
      ['2026-07-25', '2026-07-26', '2026-07-27', '2026-07-28'],
      [0.0, 0.2, 0.0, 0.1],
      [29, 29.5, 30, 28.5],
    )
    const result = mergeAndAnalyzeClimate(chartDays, dailyWeather)
    assert.equal(result.dataAvailable, true)
    assert.equal(result.insight.trend, 'falling')
    assert.equal(result.insight.impact, 'dry_period_decline')
    assert.equal(result.insight.waterFromCm, 8.1)
    assert.equal(result.insight.waterToCm, 3.2)
    assert.equal(result.insight.totalRainMm7d, 0.3)
  })

  test('rising trend + heavy rain -> rain_driven_rise', () => {
    const chartDays = [
      { label: '07-25', waterLevelCm: 1.0 },
      { label: '07-26', waterLevelCm: 3.0 },
      { label: '07-27', waterLevelCm: 6.5 },
    ]
    const dailyWeather = weather(
      ['2026-07-25', '2026-07-26', '2026-07-27'],
      [1.0, 8.0, 20.0],
      [28, 27, 26.5],
    )
    const result = mergeAndAnalyzeClimate(chartDays, dailyWeather)
    assert.equal(result.insight.trend, 'rising')
    assert.equal(result.insight.impact, 'rain_driven_rise')
    assert.equal(result.insight.totalRainMm7d, 29.0)
  })

  test('stable trend + moderate rain -> no_clear_correlation', () => {
    const chartDays = [
      { label: '07-25', waterLevelCm: 5.0 },
      { label: '07-26', waterLevelCm: 5.5 },
      { label: '07-27', waterLevelCm: 4.8 },
    ]
    const dailyWeather = weather(
      ['2026-07-25', '2026-07-26', '2026-07-27'],
      [3.0, 4.0, 2.0],
      [28, 28, 28],
    )
    const result = mergeAndAnalyzeClimate(chartDays, dailyWeather)
    assert.equal(result.insight.trend, 'stable')
    assert.equal(result.insight.impact, 'no_clear_correlation')
  })

  test('a day with null precipitation is dropped from validDays but kept in chart7d with rainMm null', () => {
    const chartDays = [
      { label: '07-25', waterLevelCm: 5.0 },
      { label: '07-26', waterLevelCm: 5.0 },
      { label: '07-27', waterLevelCm: 5.0 },
    ]
    const dailyWeather = weather(
      ['2026-07-25', '2026-07-26', '2026-07-27'],
      [1.0, null, 2.0],
      [28, 28, 26.5],
    )
    const result = mergeAndAnalyzeClimate(chartDays, dailyWeather)
    assert.equal(result.chart7d.length, 3)
    assert.equal(result.chart7d[1].rainMm, null)
    // day 2 (index 1) dropped from validDays for both trend/total calculations
    assert.equal(result.insight.totalRainMm7d, 3.0)
  })

  test('fewer than 2 valid merged days -> insight null but chart7d still returned', () => {
    const chartDays = [
      { label: '07-25', waterLevelCm: 5.0 },
      { label: '07-26', waterLevelCm: 5.0 },
    ]
    const dailyWeather = weather(['2026-07-25', '2026-07-26'], [1.0, null], [28, null])
    const result = mergeAndAnalyzeClimate(chartDays, dailyWeather)
    assert.equal(result.dataAvailable, true)
    assert.equal(result.insight, null)
    assert.equal(result.chart7d.length, 2)
  })

  test('trend uses the full chartDays window even when weather data does not cover every day (e.g. today is excluded by past_days)', () => {
    const chartDays = [
      { label: '07-29', waterLevelCm: 8.0 },
      { label: '07-30', waterLevelCm: 6.0 },
      { label: '07-31', waterLevelCm: 4.0 }, // "today" — no matching weather day below
    ]
    const dailyWeather = weather(
      ['2026-07-29', '2026-07-30'], // weather window stops at yesterday, like real Open-Meteo past_days
      [0.0, 0.0],
      [29, 29],
    )
    const result = mergeAndAnalyzeClimate(chartDays, dailyWeather)
    assert.equal(result.insight.trend, 'falling')
    assert.equal(result.insight.waterFromCm, 8.0)
    assert.equal(result.insight.waterToCm, 4.0)
  })

  test('soil moisture trend is computed independently of water-level trend and rain data', () => {
    const chartDays = [
      { label: '07-25', waterLevelCm: 5.0, soilMoisturePct: 30.0 },
      { label: '07-26', waterLevelCm: 5.0, soilMoisturePct: 25.0 },
      { label: '07-27', waterLevelCm: 5.0, soilMoisturePct: 20.0 },
    ]
    const dailyWeather = weather(['2026-07-25', '2026-07-26', '2026-07-27'], [1.0, 2.0, 1.0], [28, 28, 28])
    const result = mergeAndAnalyzeClimate(chartDays, dailyWeather)
    assert.equal(result.insight.trend, 'stable')
    assert.equal(result.insight.soilTrend, 'falling')
    assert.equal(result.insight.soilFromPct, 30.0)
    assert.equal(result.insight.soilToPct, 20.0)
  })
})

describe('pastOnlyWeather', () => {
  test('null weather passes through unchanged', () => {
    assert.equal(pastOnlyWeather(null), null)
  })

  test('drops today and future days, keeping only strictly-past entries', () => {
    const offsets = [-2, -1, 0, 1, 2]
    const dailyWeather = weather(offsets.map(isoDaysFromToday), [1, 2, 3, 4, 5], [28, 28.5, 29, 29.5, 30])
    const result = pastOnlyWeather(dailyWeather)
    assert.deepEqual(result.time, [isoDaysFromToday(-2), isoDaysFromToday(-1)])
    assert.deepEqual(result.precipitationSum, [1, 2])
    assert.deepEqual(result.temperatureMean, [28, 28.5])
  })
})

describe('regression: forecast_days=4 must not leak today into the 7-day history', () => {
  // Open-Meteo used to be requested with forecast_days=0, so "past_days=7" never included
  // today. An earlier task in this branch changed that to forecast_days=4 for the water-level
  // forecast feature, which means the raw response now includes a same-day forecast for today.
  // Today is also always the newest label in chartDays (the newest telemetry day), so without
  // upstream filtering it would pass mergeAndAnalyzeClimate's validDays check and get counted as
  // "observed" rain in totalRainMm7d — a forecast presented as history. This test feeds
  // mergeAndAnalyzeClimate the same raw shape Open-Meteo now returns (today + future days
  // included) run through pastOnlyWeather first, exactly as computeClimateAnalysis does, and
  // checks today's inflated forecast rain is excluded.
  test('totalRainMm7d and chart7d exclude a same-day forecast value for today', () => {
    const twoDaysAgoLabel = isoDaysFromToday(-2).slice(5, 10)
    const yesterdayLabel = isoDaysFromToday(-1).slice(5, 10)
    const todayLabel = isoDaysFromToday(0).slice(5, 10)

    const chartDays = [
      { label: twoDaysAgoLabel, waterLevelCm: 6.0 },
      { label: yesterdayLabel, waterLevelCm: 5.0 },
      { label: todayLabel, waterLevelCm: 4.0 }, // "today" — newest telemetry day, per the bug report
    ]
    // Shaped like Open-Meteo's forecast_days=4 response: past_days plus today plus future days,
    // all in one flat array, with no marker distinguishing observed from forecast entries.
    const dailyWeather = weather(
      [isoDaysFromToday(-2), isoDaysFromToday(-1), isoDaysFromToday(0), isoDaysFromToday(1), isoDaysFromToday(2)],
      [1.0, 2.0, 100.0, 3.0, 4.0], // today's 100mm is a same-day forecast; it must not reach totalRainMm7d
      [28, 28.5, 35, 28, 28],
    )

    const result = mergeAndAnalyzeClimate(chartDays, pastOnlyWeather(dailyWeather))
    assert.equal(result.insight.totalRainMm7d, 3.0) // 1.0 + 2.0, excluding today's 100mm
    assert.equal(result.chart7d[2].label, todayLabel)
    assert.equal(result.chart7d[2].rainMm, null) // today's bar stays the "no data yet" empty state
  })
})
