import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildGasChartTabs } from './dashboardChartTabs.js'

test('offers separate methane and CO2 tabs backed by their matching series', () => {
  const dashboard = {
    chartGas7d: [{ label: '09-01', value: 2.7 }],
    chartCo2_7d: [{ label: '09-01', value: 438 }],
  }

  assert.deepEqual(buildGasChartTabs(dashboard), [
    {
      key: 'ch4',
      label: 'CH₄ 7 วัน',
      color: '#2d6a4f',
      data: [{ label: '09-01', value: 2.7 }],
    },
    {
      key: 'co2',
      label: 'CO₂ 7 วัน',
      color: '#b45309',
      data: [{ label: '09-01', value: 438 }],
    },
  ])
})
