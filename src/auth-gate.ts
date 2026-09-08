import { fetchSession, login, signup, logout as apiLogout } from './api'
import { setPlayer, type Player } from './session'

const gate = document.getElementById('auth-gate') as HTMLDivElement
const form = document.getElementById('auth-form') as HTMLFormElement
const nameField = document.getElementById('name-field') as HTMLDivElement
const nameInput = document.getElementById('displayName') as HTMLInputElement
const emailInput = document.getElementById('email') as HTMLInputElement
const passwordInput = document.getElementById('password') as HTMLInputElement
const submitBtn = document.getElementById('auth-submit') as HTMLButtonElement
const errorEl = document.getElementById('auth-error') as HTMLDivElement
const toggleBtn = document.getElementById('auth-toggle-btn') as HTMLButtonElement
const toggleWrap = document.getElementById('auth-toggle') as HTMLDivElement

let mode: 'login' | 'signup' = 'login'

function applyMode() {
  submitBtn.textContent = mode === 'login' ? 'Log in' : 'Sign up'
  nameField.style.display = mode === 'signup' ? 'block' : 'none'
  nameInput.required = mode === 'signup'
  toggleWrap.innerHTML = ''
  const label = document.createTextNode(mode === 'login' ? 'No account yet? ' : 'Already have one? ')
  const btn = document.createElement('button')
  btn.type = 'button'
  btn.id = 'auth-toggle-btn'
  btn.textContent = mode === 'login' ? 'Sign up' : 'Log in'
  btn.addEventListener('click', () => {
    mode = mode === 'login' ? 'signup' : 'login'
    errorEl.textContent = ''
    applyMode()
  })
  toggleWrap.appendChild(label)
  toggleWrap.appendChild(btn)
}
toggleBtn.addEventListener('click', () => {
  mode = 'signup'
  applyMode()
})

form.addEventListener('submit', async (e) => {
  e.preventDefault()
  errorEl.textContent = ''
  submitBtn.disabled = true
  try {
    const email = emailInput.value.trim()
    const password = passwordInput.value
    const result =
      mode === 'login' ? await login(email, password) : await signup(email, password, nameInput.value.trim())
    if (result.error || !result.user) {
      errorEl.textContent = result.error ?? 'Something went wrong'
      return
    }
    enter(result.user)
  } finally {
    submitBtn.disabled = false
  }
})

let onReady: ((player: Player) => void) | null = null

function enter(player: Player) {
  setPlayer(player)
  gate.hidden = true
  onReady?.(player)
}

export function mountAuthGate(callback: (player: Player) => void) {
  onReady = callback
  applyMode()

  fetchSession().then((result) => {
    if (result.user) {
      enter(result.user)
    } else {
      gate.hidden = false
    }
  })
}

export function signOut() {
  apiLogout().then(() => window.location.reload())
}
