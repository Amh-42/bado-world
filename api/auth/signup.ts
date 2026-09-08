import type { VercelRequest, VercelResponse } from '@vercel/node'
import bcrypt from 'bcryptjs'
import { sql, ensureSchema } from '../_db.js'
import { signSession, setSessionCookie } from '../_auth.js'

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

  const { email, password, displayName } = (req.body ?? {}) as {
    email?: string
    password?: string
    displayName?: string
  }
  if (!email || !password || !displayName) {
    return res.status(400).json({ error: 'email, password and displayName are required' })
  }
  if (password.length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters' })
  }
  const cleanEmail = email.trim().toLowerCase()
  const cleanName = displayName.trim().slice(0, 24)
  if (!cleanName) return res.status(400).json({ error: 'displayName cannot be empty' })

  await ensureSchema()

  const existing = await sql`SELECT id FROM users WHERE email = ${cleanEmail}`
  if (existing.length > 0) {
    return res.status(409).json({ error: 'An account with that email already exists' })
  }

  const passwordHash = await bcrypt.hash(password, 10)
  const [user] = await sql`
    INSERT INTO users (email, password_hash, display_name)
    VALUES (${cleanEmail}, ${passwordHash}, ${cleanName})
    RETURNING id, display_name
  `

  const token = await signSession({ sub: user.id as string, name: user.display_name as string })
  setSessionCookie(res, token)
  res.status(201).json({ user: { id: user.id, displayName: user.display_name } })
}
