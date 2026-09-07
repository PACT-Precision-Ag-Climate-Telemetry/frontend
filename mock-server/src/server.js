import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import { toNodeHandler } from 'better-auth/node'
import { auth } from './auth.js'
import devicesRouter from './routes/devices.js'
import plotsRouter from './routes/plots.js'
import liveTelemetryRouter from './routes/liveTelemetry.js'
import seasonsRouter from './routes/seasons.js'
import adminRouter from './routes/admin.js'

const app = express()

app.use(cors({ origin: process.env.CORS_ORIGIN, credentials: true }))
app.all('/api/auth/*splat', toNodeHandler(auth))
app.use(express.json())

app.use('/v1/user/devices', devicesRouter)
app.use('/v1/user/plots', liveTelemetryRouter)
app.use('/v1/user/plots', plotsRouter)
app.use('/v1/user/seasons', seasonsRouter)
app.use('/v1/admin', adminRouter)

app.get('/', (req, res) => res.json({ message: 'Hello world!' }))

const port = process.env.PORT || 4000
app.listen(port, () => console.log(`Mock server listening on http://localhost:${port}`))
