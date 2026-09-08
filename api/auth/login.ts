import type { VercelRequest, VercelResponse } from '@vercel/node'
import bcrypt from 'bcryptjs'
import { sql, ensureSchema } from '../_db.js'
import { signSession, setSessionCookie } from '../_auth.js'

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

  const { email, password } = (req.body ?? {}) as { email?: string; password?: string }
  if (!email || !password) return res.status(400).json({ error: 'email and password are required' })

  await ensureSchema()

  const cleanEmail = email.trim().toLowerCase()
  const [user] = await sql`SELECT id, password_hash, display_name FROM users WHERE email = ${cleanEmail}`
  if (!user) return res.status(401).json({ error: 'Invalid email or password' })

  const ok = await bcrypt.compare(password, user.password_hash as string)
  if (!ok) return res.status(401).json({ error: 'Invalid email or password' })

  const token = await signSession({ sub: user.id as string, name: user.display_name as string })
  setSessionCookie(res, token)
  res.status(200).json({ user: { id: user.id, displayName: user.display_name } })
}
