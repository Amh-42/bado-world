import type { VercelRequest, VercelResponse } from '@vercel/node'
import { readSession } from '../_auth.js'

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const session = await readSession(req)
  if (!session) return res.status(401).json({ error: 'Not signed in' })
  res.status(200).json({ user: { id: session.sub, displayName: session.name } })
}
