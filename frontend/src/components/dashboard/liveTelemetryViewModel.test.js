import test from 'node:test'
import assert from 'node:assert/strict'
import {
  sensorState,
  deriveWaterLevelCm,
  formatBangkokTimestamp,
  buildLiveTelemetryView,
  liveConnectionState,
} from './liveTelemetryViewModel.js'

test('zero remains a visible waiting reading', () => {
  assert.equal(sensorState(0), 'waiting')
  const view = buildLiveTelemetryView({
    methane: 0,
    waterOffset: 150,
    waterDepth: 0,
    createdAt: '2026-09-07T07:09:27.000Z',
  })
  const methane = view.cards.find((card) => card.key === 'methane')
  assert.equal(methane.value, '0')
  assert.equal(methane.state, 'waiting')
})

test('non-zero sensor values report normally', () => {
  assert.equal(sensorState(439), 'reporting')
  assert.equal(sensorState(null), 'unavailable')
})

test('derives centimetres only from non-zero millimetre depth', () => {
  assert.equal(deriveWaterLevelCm(150, 342), -19.2)
  assert.equal(deriveWaterLevelCm(150, 0), null)
  assert.equal(deriveWaterLevelCm(null, 342), null)
})

test('formats upstream UTC time in Asia Bangkok time', () => {
  const label = formatBangkokTimestamp('2026-09-07T07:09:27.000Z')
  assert.match(label, /14:09/)
  assert.match(label, /07\/09\/2026/)
})

test('maps the complete API reading without interpreting device codes', () => {
  const view = buildLiveTelemetryView({
    temperature: 33.53,
    humidity: 57.08,
    pressure: 1008.3,
    methane: 412,
    methaneRaw: 1893,
    carbonDioxide: 439,
    waterOffset: 150,
    waterDepth: 342,
    soilMoisture: 41.7,
    soilMoistureRaw: 752,
    batteryPercentage: 82.5,
    batteryVoltage: 3921,
    status: 2,
    error: 0,
    createdAt: '2026-09-07T07:09:27.000Z',
  })

  assert.equal(view.cards.length, 8)
  assert.equal(view.cards.find((card) => card.key === 'methane').detail, 'raw 1893')
  assert.equal(view.cards.find((card) => card.key === 'carbonDioxide').value, '439')
  assert.equal(view.cards.find((card) => card.key === 'soilMoisture').detail, 'raw 752')
  assert.equal(view.cards.find((card) => card.key === 'batteryPercentage').detail, '3921 mV')
  assert.equal(view.waterLevelCm, -19.2)
  assert.equal(view.deviceStatus, 2)
  assert.equal(view.deviceError, 0)
})

test('marks retained readings as stale when the latest refresh fails', () => {
  assert.equal(liveConnectionState({ hasReading: true, error: 'upstream unavailable', loading: false }), 'stale')
  assert.equal(liveConnectionState({ hasReading: true, error: null, loading: true }), 'refreshing')
  assert.equal(liveConnectionState({ hasReading: true, error: null, loading: false }), 'connected')
})
