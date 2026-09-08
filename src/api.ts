import type { Player } from './session'

async function call(path: string, body?: unknown): Promise<{ user?: Player; error?: string }> {
  const res = await fetch(`/api/auth/${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: 'include',
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) return { error: data.error ?? `Request failed (${res.status})` }
  // The API returns { user: { id, displayName } } — normalize to the client's Player shape.
  if (data.user) return { user: { id: data.user.id, name: data.user.displayName } }
  return {}
}

export const fetchSession = () => call('me')
export const login = (email: string, password: string) => call('login', { email, password })
export const signup = (email: string, password: string, displayName: string) =>
  call('signup', { email, password, displayName })
export const logout = () => call('logout', {})
