function toChart(rows, pick) {
  return [...rows].reverse().map((row) => ({
    label: row.createdAt.toISOString().slice(5, 10),
    value: pick(row),
  }))
}

export function buildSupplementaryGasCharts(rows) {
  return {
    chartGas7d: toChart(rows, (row) => row.methaneLevel ?? 0),
    chartCo2_7d: toChart(rows, (row) => row.carbonDioxideLevel ?? 0),
  }
}
