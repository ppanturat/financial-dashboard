import { Logo } from '../components/Logo'
import { useState, useEffect } from 'react'
import { isUsernameAvailable } from '../hooks/useAuth'

const inputStyle = {
  display: 'block',
  width: '100%',
  padding: '11px 14px',
  borderRadius: 10,
  border: '1px solid var(--border-md)',
  background: 'var(--surface-2)',
  color: 'var(--text)',
  fontSize: 'var(--fs-base)',
  fontFamily: 'var(--font-body), sans-serif',
  outline: 'none',
  boxSizing: 'border-box',
  transition: 'border-color .15s',
}

function Field({ error, hint, children }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      {children}
      {error ? (
        <span
          style={{ fontSize: 'var(--fs-sm)', color: 'var(--red)', fontWeight: 500, paddingLeft: 2 }}
        >
          {error}
        </span>
      ) : (
        hint && (
          <span
            style={{
              fontSize: 'var(--fs-sm)',
              color: 'var(--muted)',
              fontWeight: 500,
              paddingLeft: 2,
            }}
          >
            {hint}
          </span>
        )
      )}
    </div>
  )
}

// ── Password field with show/hide toggle ──────────────────────────────────────
function PasswordField({ value, onChange, placeholder, autoComplete, error, onFocus, onBlur }) {
  const [show, setShow] = useState(false)
  return (
    <div style={{ position: 'relative' }}>
      <input
        type={show ? 'text' : 'password'}
        placeholder={placeholder}
        autoComplete={autoComplete}
        value={value}
        onChange={onChange}
        style={{
          ...inputStyle,
          paddingRight: 42,
          borderColor: error ? 'var(--red-border-strong)' : undefined,
        }}
        onFocus={onFocus}
        onBlur={onBlur}
        required
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        style={{
          position: 'absolute',
          right: 12,
          top: '50%',
          transform: 'translateY(-50%)',
          background: 'none',
          border: 'none',
          cursor: 'pointer',
          padding: 2,
          color: 'var(--muted)',
          fontSize: 'var(--fs-lg)',
          lineHeight: 1,
          display: 'flex',
          alignItems: 'center',
        }}
        tabIndex={-1}
        aria-label={show ? 'Hide password' : 'Show password'}
      >
        {show ? (
          // eye-off icon
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
            <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
            <line x1="1" y1="1" x2="23" y2="23" />
          </svg>
        ) : (
          // eye icon
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
        )}
      </button>
    </div>
  )
}

// ── General error banner ──────────────────────────────────────────────────────
function ErrorBanner({ message }) {
  if (!message) return null
  return (
    <div
      style={{
        background: 'var(--red-bg)',
        border: '1px solid var(--red-border)',
        borderRadius: 8,
        padding: '10px 13px',
        fontSize: 'var(--fs-md)',
        color: 'var(--red)',
        fontWeight: 500,
      }}
    >
      {message}
    </div>
  )
}

// shared demo login (created by scripts/seed_demo.py). The button only shows
// when both are set, so deployments without a demo account are unchanged.
const DEMO_EMAIL = import.meta.env.VITE_DEMO_EMAIL
const DEMO_PASSWORD = import.meta.env.VITE_DEMO_PASSWORD
const DEMO_ENABLED = Boolean(DEMO_EMAIL && DEMO_PASSWORD)

// ─────────────────────────────────────────────────────────────────────────────
export function AuthPage({ onSignIn, onSignUp, onResetPassword }) {
  const [view, setView] = useState('login')

  // login state
  const [loginEmail, setLoginEmail] = useState('')
  const [loginPassword, setLoginPassword] = useState('')
  const [loginErrors, setLoginErrors] = useState({})

  // register state
  const [regName, setRegName] = useState('')
  const [regUsername, setRegUsername] = useState('')
  const [regEmail, setRegEmail] = useState('')
  const [regPassword, setRegPassword] = useState('')
  const [regInvite, setRegInvite] = useState('')
  const [regErrors, setRegErrors] = useState({})

  // forgot-password state
  const [resetEmail, setResetEmail] = useState('')
  const [resetError, setResetError] = useState('')
  const [resendIn, setResendIn] = useState(0)

  const [loading, setLoading] = useState(false)
  const [sentEmail, setSentEmail] = useState('')

  // live "username taken" check while typing, debounced so it doesn't fire on
  // every keystroke. Result is keyed by the username it was checked for, so a
  // slow answer for an older value never shows against the current one.
  const [usernameCheck, setUsernameCheck] = useState({ name: '', available: null })
  const trimmedUsername = regUsername.trim()
  const usernameLive =
    view === 'register' && trimmedUsername.length >= 3 && usernameCheck.name === trimmedUsername
      ? usernameCheck.available
      : null
  useEffect(() => {
    if (view !== 'register' || trimmedUsername.length < 3) return
    let cancelled = false
    const id = setTimeout(async () => {
      const available = await isUsernameAvailable(trimmedUsername)
      if (!cancelled) setUsernameCheck({ name: trimmedUsername, available })
    }, 350)
    return () => {
      cancelled = true
      clearTimeout(id)
    }
  }, [view, trimmedUsername])
  const usernameError =
    regErrors.username ||
    (usernameLive === false ? `@${trimmedUsername} is already taken` : undefined)

  useEffect(() => {
    if (resendIn <= 0) return
    const id = setInterval(() => setResendIn((s) => s - 1), 1000)
    return () => clearInterval(id)
  }, [resendIn])

  const handleToggleView = () => {
    setView((v) => (v === 'login' ? 'register' : 'login'))
    setLoginErrors({})
    setRegErrors({})
  }

  const handleDemoSignIn = async () => {
    setLoginErrors({})
    setLoading(true)
    try {
      const result = await onSignIn(DEMO_EMAIL, DEMO_PASSWORD)
      if (result?.error) {
        setLoginErrors({ general: 'The demo is unavailable right now. Please try again later.' })
      }
    } finally {
      setLoading(false)
    }
  }

  // wrapped in try/finally so the button never gets stuck on "Signing in..."
  const handleLoginSubmit = async (e) => {
    e.preventDefault()
    setLoginErrors({})
    setLoading(true)

    try {
      const result = await onSignIn(loginEmail, loginPassword)

      const error = result?.error ?? null

      if (error) {
        const msg = error.message?.toLowerCase() || ''
        if (
          msg.includes('invalid') ||
          msg.includes('credentials') ||
          msg.includes('password') ||
          msg.includes('email')
        ) {
          setLoginErrors({ general: 'Incorrect email or password. Please try again.' })
        } else if (msg.includes('confirm') || msg.includes('verified')) {
          setLoginErrors({ general: 'Please verify your email before signing in.' })
        } else if (msg.includes('network') || msg.includes('fetch') || msg.includes('connection')) {
          setLoginErrors({ general: 'Connection error. Check your internet and try again.' })
        } else if (msg.includes('not configured')) {
          setLoginErrors({
            general: 'Authentication is not set up on this deployment. Contact support.',
          })
        } else {
          setLoginErrors({ general: error.message || 'Sign in failed. Please try again.' })
        }
      }
      // on success, onAuthStateChange fires and App re-renders past this page
    } catch (err) {
      // shouldn't happen since useAuth wraps everything, kept as a safety net
      console.error('[AuthPage] unexpected sign-in error:', err)
      setLoginErrors({ general: 'An unexpected error occurred. Please try again.' })
    } finally {
      setLoading(false)
    }
  }

  const handleRegisterSubmit = async (e) => {
    e.preventDefault()

    // client-side validation first, no network call needed
    const errs = {}
    if (!regName.trim()) errs.name = 'Display name is required'
    if (!regUsername.trim()) errs.username = 'Username is required'
    else if (regUsername.length < 3) errs.username = 'Username must be at least 3 characters'
    else if (!/^[a-z0-9_]+$/.test(regUsername))
      errs.username = 'Only lowercase letters, numbers and underscores'
    else if (usernameLive === false) errs.username = `@${trimmedUsername} is already taken`
    if (!regEmail.trim()) errs.email = 'Email is required'
    if (!regPassword) errs.password = 'Password is required'
    else if (regPassword.length < 6) errs.password = 'Password must be at least 6 characters'
    if (!regInvite.trim()) errs.invite = 'An invite code is required'

    if (Object.keys(errs).length) {
      setRegErrors(errs)
      return
    }

    setRegErrors({})
    setLoading(true)

    try {
      const result = await onSignUp(regEmail, regPassword, regName.trim(), regUsername, regInvite)
      const error = result?.error ?? null

      if (error) {
        const msg = error.message?.toLowerCase() || ''
        if (msg.includes('invite code')) {
          setRegErrors({ invite: error.message })
        } else if (msg.includes('username') || msg.includes('taken')) {
          setRegErrors({ username: error.message })
        } else if (msg.includes('email') && msg.includes('already')) {
          setRegErrors({ email: 'An account with this email already exists.' })
        } else if (msg.includes('password')) {
          setRegErrors({ password: error.message })
        } else if (msg.includes('network') || msg.includes('fetch') || msg.includes('connection')) {
          setRegErrors({ general: 'Connection error. Check your internet and try again.' })
        } else {
          setRegErrors({ general: error.message || 'Registration failed. Please try again.' })
        }
      } else {
        setSentEmail(regEmail)
        setView('check_email')
      }
    } catch (err) {
      console.error('[AuthPage] unexpected sign-up error:', err)
      setRegErrors({ general: 'An unexpected error occurred. Please try again.' })
    } finally {
      setLoading(false)
    }
  }

  // ── forgot-password submit ──────────────────────────────────────────────────
  const handleResetSubmit = async (e) => {
    e.preventDefault()
    if (!resetEmail.trim()) {
      setResetError('Email is required')
      return
    }
    setResetError('')
    setLoading(true)
    try {
      const result = await onResetPassword(resetEmail.trim())
      const error = result?.error ?? null
      if (error) {
        setResetError(error.message || 'Could not send reset email. Please try again.')
      } else {
        setSentEmail(resetEmail.trim())
        setView('reset_sent')
        setResendIn(60)
      }
    } catch (err) {
      console.error('[AuthPage] unexpected reset-password error:', err)
      setResetError('An unexpected error occurred. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const handleResend = async () => {
    if (resendIn > 0 || loading) return
    setLoading(true)
    try {
      await onResetPassword(sentEmail)
      setResendIn(60)
    } finally {
      setLoading(false)
    }
  }

  // ── check-email confirmation screen ─────────────────────────────────────────
  if (view === 'check_email')
    return (
      <div className="auth-wrap">
        <div className="auth-card">
          <Logo className="auth-logo" />
          <h2>Check your email</h2>
          <p className="auth-sub">
            Confirmation link sent to <strong>{sentEmail}</strong>
          </p>
          <p
            style={{
              fontSize: 'var(--fs-md)',
              color: 'var(--muted)',
              margin: '8px 0 16px',
              textAlign: 'center',
              lineHeight: 1.5,
            }}
          >
            Click the link in the email to activate your account, then sign in below.
          </p>
          <button className="btn-text" onClick={() => setView('login')}>
            Back to sign in
          </button>
        </div>
      </div>
    )

  // ── forgot-password form ─────────────────────────────────────────────────────
  if (view === 'forgot')
    return (
      <div className="auth-wrap">
        <div className="auth-card">
          <Logo className="auth-logo" />
          <h2>Reset your password</h2>
          <p className="auth-sub">Enter your email and we'll send you a reset link</p>

          <form
            className="auth-form"
            onSubmit={handleResetSubmit}
            style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
            noValidate
          >
            <ErrorBanner message={resetError} />
            <Field>
              <input
                type="email"
                placeholder="Email address"
                autoComplete="email"
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                style={{
                  ...inputStyle,
                  borderColor: resetError ? 'var(--red-border-strong)' : undefined,
                }}
                onFocus={(e) => (e.target.style.borderColor = 'var(--accent)')}
                onBlur={(e) =>
                  (e.target.style.borderColor = resetError
                    ? 'var(--red-border-strong)'
                    : 'var(--border-md)')
                }
                required
              />
            </Field>
            <button
              className="btn-primary"
              type="submit"
              disabled={loading}
              style={{ marginTop: 4 }}
            >
              {loading ? 'Sending…' : 'Send reset link'}
            </button>
          </form>

          <button
            className="btn-text"
            onClick={() => {
              setView('login')
              setResetError('')
            }}
            type="button"
          >
            Back to sign in
          </button>
        </div>
      </div>
    )

  // ── reset-link-sent screen with resend countdown ────────────────────────────
  if (view === 'reset_sent')
    return (
      <div className="auth-wrap">
        <div className="auth-card">
          <Logo className="auth-logo" />
          <h2>Check your email</h2>
          <p className="auth-sub">
            Reset link sent to <strong>{sentEmail}</strong>
          </p>
          <p
            style={{
              fontSize: 'var(--fs-md)',
              color: 'var(--muted)',
              margin: '8px 0 16px',
              textAlign: 'center',
              lineHeight: 1.5,
            }}
          >
            Click the link in the email to set a new password. Didn't get it? Check spam, or resend
            below.
          </p>

          <button
            className="btn-primary"
            type="button"
            onClick={handleResend}
            disabled={resendIn > 0 || loading}
            style={{ marginBottom: 10 }}
          >
            {loading ? 'Sending…' : resendIn > 0 ? `Resend in ${resendIn}s` : 'Resend email'}
          </button>

          <button className="btn-text" onClick={() => setView('login')} type="button">
            Back to sign in
          </button>
        </div>
      </div>
    )

  // ── main auth card ──────────────────────────────────────────────────────────
  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <Logo className="auth-logo" />
        <h2>{view === 'login' ? 'Welcome Back' : 'Create Account'}</h2>
        <p className="auth-sub">
          {view === 'login' ? 'Sign in to your dashboard' : 'Start tracking your portfolio'}
        </p>

        {/* ── Login form ── */}
        {view === 'login' && (
          <form
            className="auth-form"
            onSubmit={handleLoginSubmit}
            style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
            noValidate
          >
            <ErrorBanner message={loginErrors.general} />

            <Field error={loginErrors.email}>
              <input
                type="email"
                placeholder="Email address"
                autoComplete="username email"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                style={{
                  ...inputStyle,
                  borderColor: loginErrors.email ? 'var(--red-border-strong)' : undefined,
                }}
                onFocus={(e) => (e.target.style.borderColor = 'var(--accent)')}
                onBlur={(e) =>
                  (e.target.style.borderColor = loginErrors.email
                    ? 'var(--red-border-strong)'
                    : 'var(--border-md)')
                }
                required
              />
            </Field>

            <Field error={loginErrors.password}>
              <PasswordField
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="Password"
                autoComplete="current-password"
                error={loginErrors.password}
                onFocus={(e) => (e.target.style.borderColor = 'var(--accent)')}
                onBlur={(e) =>
                  (e.target.style.borderColor = loginErrors.password
                    ? 'var(--red-border-strong)'
                    : 'var(--border-md)')
                }
              />
            </Field>

            <button
              type="button"
              onClick={() => {
                setView('forgot')
                setResetEmail(loginEmail)
                setResetError('')
              }}
              style={{
                background: 'none',
                border: 'none',
                padding: 0,
                alignSelf: 'flex-end',
                color: 'var(--muted)',
                fontSize: 'var(--fs-sm)',
                cursor: 'pointer',
                marginTop: -6,
              }}
            >
              Forgot password?
            </button>

            <button
              className="btn-primary"
              type="submit"
              disabled={loading}
              style={{ marginTop: 4 }}
            >
              {loading ? 'Signing in…' : 'Sign in'}
            </button>

            {DEMO_ENABLED && (
              <button
                type="button"
                onClick={handleDemoSignIn}
                disabled={loading}
                style={{
                  width: '100%',
                  background: 'transparent',
                  color: 'var(--text)',
                  border: '1px solid var(--border-md)',
                  borderRadius: 8,
                  fontFamily: 'var(--font-body), sans-serif',
                  fontSize: 'var(--fs-lg)',
                  fontWeight: 600,
                  padding: 11,
                  cursor: loading ? 'not-allowed' : 'pointer',
                  opacity: loading ? 0.5 : 1,
                }}
              >
                Try the demo
              </button>
            )}
          </form>
        )}

        {/* ── Register form ── */}
        {view === 'register' && (
          <form
            className="auth-form"
            onSubmit={handleRegisterSubmit}
            style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
            noValidate
          >
            <ErrorBanner message={regErrors.general} />

            <Field error={regErrors.name}>
              <input
                type="text"
                placeholder="Display name"
                autoComplete="name"
                value={regName}
                onChange={(e) => setRegName(e.target.value)}
                style={{
                  ...inputStyle,
                  borderColor: regErrors.name ? 'var(--red-border-strong)' : undefined,
                }}
                onFocus={(e) => (e.target.style.borderColor = 'var(--accent)')}
                onBlur={(e) =>
                  (e.target.style.borderColor = regErrors.name
                    ? 'var(--red-border-strong)'
                    : 'var(--border-md)')
                }
              />
            </Field>

            <Field
              error={usernameError}
              hint={usernameLive === true ? `@${trimmedUsername} is available` : undefined}
            >
              <div style={{ position: 'relative' }}>
                <span
                  style={{
                    position: 'absolute',
                    left: 14,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--muted)',
                    fontSize: 'var(--fs-base)',
                    pointerEvents: 'none',
                  }}
                >
                  @
                </span>
                <input
                  type="text"
                  placeholder="username"
                  autoComplete="username"
                  value={regUsername}
                  onChange={(e) => {
                    setRegUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))
                    if (regErrors.username)
                      setRegErrors((prev) => ({ ...prev, username: undefined }))
                  }}
                  style={{
                    ...inputStyle,
                    paddingLeft: 30,
                    borderColor: usernameError ? 'var(--red-border-strong)' : undefined,
                  }}
                  onFocus={(e) => (e.target.style.borderColor = 'var(--accent)')}
                  onBlur={(e) =>
                    (e.target.style.borderColor = usernameError
                      ? 'var(--red-border-strong)'
                      : 'var(--border-md)')
                  }
                />
              </div>
            </Field>

            <Field error={regErrors.email}>
              <input
                type="email"
                placeholder="Email address"
                autoComplete="email"
                value={regEmail}
                onChange={(e) => setRegEmail(e.target.value)}
                style={{
                  ...inputStyle,
                  borderColor: regErrors.email ? 'var(--red-border-strong)' : undefined,
                }}
                onFocus={(e) => (e.target.style.borderColor = 'var(--accent)')}
                onBlur={(e) =>
                  (e.target.style.borderColor = regErrors.email
                    ? 'var(--red-border-strong)'
                    : 'var(--border-md)')
                }
                required
              />
            </Field>

            <Field error={regErrors.password}>
              <PasswordField
                value={regPassword}
                onChange={(e) => setRegPassword(e.target.value)}
                placeholder="Password (min 6 chars)"
                autoComplete="new-password"
                error={regErrors.password}
                onFocus={(e) => (e.target.style.borderColor = 'var(--accent)')}
                onBlur={(e) =>
                  (e.target.style.borderColor = regErrors.password
                    ? 'var(--red-border-strong)'
                    : 'var(--border-md)')
                }
              />
            </Field>

            <Field error={regErrors.invite}>
              <input
                type="text"
                placeholder="Invite code"
                autoComplete="off"
                spellCheck={false}
                value={regInvite}
                onChange={(e) => setRegInvite(e.target.value.toUpperCase())}
                style={{
                  ...inputStyle,
                  borderColor: regErrors.invite ? 'var(--red-border-strong)' : undefined,
                }}
                onFocus={(e) => (e.target.style.borderColor = 'var(--accent)')}
                onBlur={(e) =>
                  (e.target.style.borderColor = regErrors.invite
                    ? 'var(--red-border-strong)'
                    : 'var(--border-md)')
                }
              />
            </Field>

            <button
              className="btn-primary"
              type="submit"
              disabled={loading}
              style={{ marginTop: 4 }}
            >
              {loading ? 'Creating account…' : 'Create account'}
            </button>
          </form>
        )}

        <button className="btn-text" onClick={handleToggleView} type="button">
          {view === 'login'
            ? "Don't have an account? Register"
            : 'Already have an account? Sign in'}
        </button>
      </div>
    </div>
  )
}
