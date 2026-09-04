const GAS_CHARTS = [
  { key: 'ch4', label: 'CH₄ 7 วัน', color: '#2d6a4f', source: 'chartGas7d' },
  // Warm amber separates CO₂ from methane while staying legible against the white chart card.
  { key: 'co2', label: 'CO₂ 7 วัน', color: '#b45309', source: 'chartCo2_7d' },
]

export function buildGasChartTabs(dashboard) {
  return GAS_CHARTS.map(({ source, ...tab }) => ({
    ...tab,
    data: (dashboard[source] || []).map((point) => ({ label: point.label, value: point.value })),
  }))
}
