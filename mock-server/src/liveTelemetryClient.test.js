import test from 'node:test'
import assert from 'node:assert/strict'
import { fetchLatestTelemetry, LiveTelemetryError } from './liveTelemetryClient.js'

const READING = {
  id: 'reading-1',
  deviceId: 'TES-MBO-7ovI',
  temperature: 33.53,
  humidity: 57.08,
  pressure: 0,
  methane: 0,
  methaneRaw: 0,
  carbonDioxide: 439,
  waterOffset: 150,
  waterDepth: 0,
  soilMoisture: 0,
  soilMoistureRaw: 752,
  batteryPercentage: 100,
  batteryVoltage: 13190,
  status: 2,
  error: 0,
  createdAt: '2026-09-07T07:09:27.000Z',
}

test('requests one latest reading with the bearer token and preserves zeros', async () => {
  let captured
  const fetchImpl = async (url, options) => {
    captured = { url: String(url), options }
    return new Response(JSON.stringify({
      deviceId: READING.deviceId,
      limit: 1,
      offset: 0,
      order: 'desc',
      count: 1,
      readings: [READING],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }

  const result = await fetchLatestTelemetry({
    deviceId: READING.deviceId,
    baseUrl: 'https://api.pact.in.th',
    token: 'test-token',
    fetchImpl,
  })

  const url = new URL(captured.url)
  assert.equal(url.pathname, '/telemetry/devices/TES-MBO-7ovI')
  assert.equal(url.searchParams.get('limit'), '1')
  assert.equal(captured.options.headers.Authorization, 'Bearer test-token')
  assert.equal(result.reading.waterDepth, 0)
  assert.equal(result.reading.methane, 0)
  assert.deepEqual(result, { deviceId: READING.deviceId, reading: READING })
})

test('fails closed when live telemetry configuration is missing', async () => {
  let called = false
  await assert.rejects(
    fetchLatestTelemetry({
      deviceId: READING.deviceId,
      baseUrl: '',
      token: '',
      fetchImpl: async () => { called = true },
    }),
    (error) => error instanceof LiveTelemetryError && error.status === 503,
  )
  assert.equal(called, false)
})

test('treats a malformed upstream base URL as sanitized configuration failure', async () => {
  await assert.rejects(
    fetchLatestTelemetry({
      deviceId: READING.deviceId,
      baseUrl: 'not a URL containing must-not-escape',
      token: 'must-not-escape',
      fetchImpl: async () => { throw new Error('fetch should not run') },
    }),
    (error) => {
      assert.equal(error instanceof LiveTelemetryError, true)
      assert.equal(error.status, 503)
      assert.equal(error.message, 'Live telemetry is not configured')
      assert.equal(error.message.includes('must-not-escape'), false)
      return true
    },
  )
})

test('converts upstream failure and malformed data to a sanitized 502', async () => {
  for (const fetchImpl of [
    async () => new Response('upstream secret detail', { status: 500 }),
    async () => new Response(JSON.stringify({ readings: [] }), { status: 200 }),
  ]) {
    await assert.rejects(
      fetchLatestTelemetry({
        deviceId: READING.deviceId,
        baseUrl: 'https://api.pact.in.th',
        token: 'must-not-escape',
        fetchImpl,
      }),
      (error) => {
        assert.equal(error instanceof LiveTelemetryError, true)
        assert.equal(error.status, 502)
        assert.equal(error.message.includes('must-not-escape'), false)
        assert.equal(error.message.includes('upstream secret detail'), false)
        return true
      },
    )
  }
})
