import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import { toNodeHandler } from 'better-auth/node'
import { auth } from './auth.js'

const app = express()

app.use(cors({ origin: process.env.CORS_ORIGIN, credentials: true }))
app.all('/api/auth/*splat', toNodeHandler(auth))
app.use(express.json())

app.get('/', (req, res) => res.json({ message: 'Hello world!' }))

const port = process.env.PORT || 4000
app.listen(port, () => console.log(`Mock server listening on http://localhost:${port}`))
