import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { mergeAndAnalyzeClimate } from './climate.js'

function weather(time, precip, temp) {
  return { time, precipitationSum: precip, temperatureMean: temp }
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
    assert.equal(result.insight.trendText, 'ระดับน้ำมีแนวโน้มลดลงต่อเนื่อง 4 วัน (จาก 8.1 ซม. เหลือ 3.2 ซม.)')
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
    assert.equal(result.insight.trendText, 'ระดับน้ำมีแนวโน้มลดลงต่อเนื่อง 3 วัน (จาก 8.0 ซม. เหลือ 4.0 ซม.)')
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
    assert.equal(result.insight.soilTrendText, 'ความชื้นดินมีแนวโน้มลดลง (จาก 30.0% เหลือ 20.0%)')
  })
})
