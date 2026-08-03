import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { buildWeatherUrl } from './weatherClient.js'

describe('buildWeatherUrl', () => {
  const url = new URL(buildWeatherUrl(13.7278, 100.7773))

  test('requests forecast_days=4, not 3', () => {
    // Open-Meteo counts today itself as the first forecast day, so 3 days strictly *after*
    // today requires asking for 4 — this is the exact regression that broke finding 1, and this
    // assertion must fail if forecast_days is ever set back to 3.
    assert.equal(url.searchParams.get('forecast_days'), '4')
  })

  test('requests past_days=7', () => {
    assert.equal(url.searchParams.get('past_days'), '7')
  })

  test('requests timezone=UTC', () => {
    // futureRainMm compares ISO date strings against a UTC "today" — a different timezone here
    // would silently misalign the day boundary the filter relies on.
    assert.equal(url.searchParams.get('timezone'), 'UTC')
  })

  test('threads latitude and longitude through from the arguments', () => {
    const u = new URL(buildWeatherUrl(13.7278, 100.7773))
    assert.equal(u.searchParams.get('latitude'), '13.7278')
    assert.equal(u.searchParams.get('longitude'), '100.7773')
  })
})
