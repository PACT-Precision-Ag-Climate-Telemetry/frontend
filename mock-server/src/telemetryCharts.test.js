import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildSupplementaryGasCharts } from './telemetryCharts.js'

test('builds aligned seven-day methane and CO2 series from telemetry', () => {
  const rowsNewestFirst = [
    {
      createdAt: new Date('2026-09-01T10:00:00.000Z'),
      methaneLevel: 2.7,
      carbonDioxideLevel: 438,
    },
    {
      createdAt: new Date('2026-08-31T10:00:00.000Z'),
      methaneLevel: 2.4,
      carbonDioxideLevel: 425,
    },
  ]

  assert.deepEqual(buildSupplementaryGasCharts(rowsNewestFirst), {
    chartGas7d: [
      { label: '08-31', value: 2.4 },
      { label: '09-01', value: 2.7 },
    ],
    chartCo2_7d: [
      { label: '08-31', value: 425 },
      { label: '09-01', value: 438 },
    ],
  })
})
