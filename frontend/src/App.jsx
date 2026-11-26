import { useEffect, useState } from 'react'
import api from './api'
import Dashboard from './Dashboard'
import { unregisterFCMDevice } from './firebaseMessaging'

const initialForm = {
  username: '',
  email: '',
  password: '',
  password_confirm: '',
}

function getErrorMessage(error) {
  const data = error.response?.data
  if (!data) {
    return 'Could not connect to the API. Check that the backend is running.'
  }

  return Object.entries(data)
    .map(([key, value]) => {
      const message = Array.isArray(value)
        ? value.join(', ')
        : typeof value === 'object'
          ? JSON.stringify(value)
          : value
      return `${key}: ${message}`
    })
    .join(' | ')
}

export default function App() {
  const [mode, setMode] = useState('register')
  const [form, setForm] = useState(initialForm)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [token, setToken] = useState(localStorage.getItem('bb_access') || '')

  useEffect(() => {
    function handleSessionExpired() {
      setToken('')
      setMode('login')
      setForm((current) => ({
        ...current,
        password: '',
        password_confirm: '',
      }))
      setMessage('Your session expired. Please log in again.')
    }

    window.addEventListener('bb:session-expired', handleSessionExpired)
    return () => window.removeEventListener('bb:session-expired', handleSessionExpired)
  }, [])

  function updateForm(event) {
    const { name, value } = event.target
    setForm((current) => ({ ...current, [name]: value }))
  }

  async function submit(event) {
    event.preventDefault()
    setMessage('')
    setBusy(true)

    try {
      if (mode === 'register') {
        await api.post('/auth/register/', form)
        setMessage('Account created. You can now log in.')
        setMode('login')
        return
      }

      const response = await api.post('/auth/token/', {
        username: form.username,
        password: form.password,
      })
      localStorage.setItem('bb_access', response.data.access)
      localStorage.setItem('bb_refresh', response.data.refresh)
      setToken(response.data.access)
      setForm((current) => ({
        ...current,
        password: '',
        password_confirm: '',
      }))
      setMessage('Login successful.')
    } catch (error) {
      setMessage(getErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function logout() {
    let cleanupMessage = ''
    try {
      await unregisterFCMDevice()
    } catch {
      cleanupMessage = 'You logged out, but this browser notification device could not be unregistered.'
    }
    localStorage.removeItem('bb_access')
    localStorage.removeItem('bb_refresh')
    setToken('')
    setMode('login')
    setForm((current) => ({
      ...current,
      password: '',
      password_confirm: '',
    }))
    setMessage(cleanupMessage || 'You have logged out.')
  }

  if (token) {
    return <Dashboard onLogout={logout} />
  }

  const registering = mode === 'register'

  return (
    <main className="page">
      <nav className="nav">
        <div className="brand-mark">B</div>
        <span>BudgetBuddy</span>
        <span className="nav-tag">STUDENT FINANCE</span>
      </nav>

      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">YOUR MONEY, MORE INTENTIONAL</p>
          <h1>
            Small steps today.
            <br />
            <em>Better habits tomorrow.</em>
          </h1>
          <p className="intro">
            A simple starting point for understanding your money, building
            healthy habits, and working toward your goals.
          </p>
          <div className="feature-row">
            <span>✓ Track spending</span>
            <span>✓ Plan ahead</span>
            <span>✓ Save with purpose</span>
          </div>
        </div>

        <div className="auth-card">
          <div className="card-heading">
            <p className="eyebrow">WELCOME TO BUDGETBUDDY</p>
            <h2>{registering ? 'Create your account' : 'Welcome back'}</h2>
            <p>
              {registering
                ? 'Start building better money habits.'
                : 'Log in to continue.'}
            </p>
          </div>

          <form onSubmit={submit}>
            <label>
              Username
              <input
                name="username"
                autoComplete="username"
                value={form.username}
                onChange={updateForm}
                required
                minLength="3"
                placeholder="Choose a username"
              />
            </label>

            {registering && (
              <label>
                Email address
                <input
                  name="email"
                  type="email"
                  autoComplete="email"
                  value={form.email}
                  onChange={updateForm}
                  required
                  placeholder="you@example.com"
                />
              </label>
            )}

            <label>
              Password
              <input
                name="password"
                type="password"
                autoComplete={registering ? 'new-password' : 'current-password'}
                value={form.password}
                onChange={updateForm}
                required
                minLength="8"
                placeholder="At least 8 characters"
              />
            </label>

            {registering && (
              <label>
                Confirm password
                <input
                  name="password_confirm"
                  type="password"
                  autoComplete="new-password"
                  value={form.password_confirm}
                  onChange={updateForm}
                  required
                  placeholder="Enter password again"
                />
              </label>
            )}

            <button className="primary" disabled={busy}>
              {busy
                ? 'Please wait…'
                : registering
                  ? 'Create account'
                  : 'Log in'}
            </button>

            <p className="switch">
              {registering ? 'Already registered?' : 'New to BudgetBuddy?'}{' '}
              <button
                type="button"
                className="link"
                onClick={() => {
                  setMode(registering ? 'login' : 'register')
                  setMessage('')
                }}
              >
                {registering ? 'Log in' : 'Create an account'}
              </button>
            </p>
          </form>

          {message && (
            <p className="message" role="status">
              {message}
            </p>
          )}
        </div>
      </section>

      <footer>
        BudgetBuddy · Personal finance tracking
      </footer>
    </main>
  )
}
