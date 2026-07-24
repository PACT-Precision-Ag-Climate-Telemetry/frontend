import { auth } from '../auth.js'

export async function requireSession(req, res, next) {
  const session = await auth.api.getSession({ headers: req.headers })
  if (!session) return res.status(401).json({ message: 'Unauthorized' })
  req.userId = session.user.id
  next()
}
