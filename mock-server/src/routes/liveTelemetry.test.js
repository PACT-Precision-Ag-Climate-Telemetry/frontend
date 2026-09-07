import test from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import { createLiveTelemetryRouter } from './liveTelemetry.js'
import { LiveTelemetryError } from '../liveTelemetryClient.js'

async function withServer(dependencies, run) {
  const app = express()
  app.use('/v1/user/plots', createLiveTelemetryRouter({
    ...dependencies,
    sessionMiddleware: (req, _res, next) => { req.userId = 'user-1'; next() },
  }))
  const server = app.listen(0)
  await new Promise((resolve) => server.once('listening', resolve))
  try {
    const { port } = server.address()
    await run(`http://127.0.0.1:${port}`)
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
}

test('loads telemetry for the signed-in farmer plot device', async () => {
  let plotQuery
  let requestedDeviceId
  await withServer({
    prismaClient: {
      plot: {
        findFirst: async (query) => {
          plotQuery = query
          return { deviceId: 'TES-MBO-7ovI' }
        },
      },
    },
    fetchLatest: async ({ deviceId }) => {
      requestedDeviceId = deviceId
      return { deviceId, reading: { waterDepth: 0 } }
    },
  }, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/v1/user/plots/plot-1/live-telemetry`)
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), {
      data: { deviceId: 'TES-MBO-7ovI', reading: { waterDepth: 0 } },
    })
  })

  assert.deepEqual(plotQuery, {
    where: { id: 'plot-1', farmerUserId: 'user-1' },
    select: { deviceId: true },
  })
  assert.equal(requestedDeviceId, 'TES-MBO-7ovI')
})

test('does not contact upstream for an absent, unowned, or unlinked plot', async () => {
  for (const plot of [null, { deviceId: null }]) {
    let upstreamCalls = 0
    await withServer({
      prismaClient: { plot: { findFirst: async () => plot } },
      fetchLatest: async () => { upstreamCalls += 1 },
    }, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/v1/user/plots/not-mine/live-telemetry`)
      assert.equal(response.status, 404)
      assert.deepEqual(await response.json(), { message: 'ไม่พบข้อมูล telemetry ของแปลงนี้' })
    })
    assert.equal(upstreamCalls, 0)
  }
})

test('maps live telemetry client failures to sanitized service responses', async () => {
  for (const status of [502, 503]) {
    const message = status === 503
      ? 'Live telemetry is not configured'
      : 'Live telemetry upstream request failed'
    await withServer({
      prismaClient: {
        plot: { findFirst: async () => ({ deviceId: 'TES-MBO-7ovI' }) },
      },
      fetchLatest: async () => { throw new LiveTelemetryError(message, status) },
    }, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/v1/user/plots/plot-1/live-telemetry`)
      assert.equal(response.status, status)
      assert.deepEqual(await response.json(), { message })
    })
  }
})
