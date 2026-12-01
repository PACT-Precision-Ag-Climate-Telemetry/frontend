import { betterAuth } from 'better-auth'
import { admin } from 'better-auth/plugins'
import { prismaAdapter } from 'better-auth/adapters/prisma'
import { prisma } from './db.js'
import { PRESENTATION_EMAIL, seedPresentationForUser } from './seedPresentation.js'

export const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: 'sqlite' }),
  emailAndPassword: { enabled: true },
  baseURL: process.env.BETTER_AUTH_URL,
  secret: process.env.BETTER_AUTH_SECRET,
  trustedOrigins: [process.env.CORS_ORIGIN],
  plugins: [admin()],
  databaseHooks: {
    user: {
      create: {
        after: async (user) => {
          if (user.email.toLowerCase() !== PRESENTATION_EMAIL) return
          try {
            await seedPresentationForUser(user)
          } catch (error) {
            console.error('[presentation-seed] Import failed:', error.message)
          }
        },
      },
    },
  },
})
