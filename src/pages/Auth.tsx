import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link } from '../components/Link'
import { RookLogo } from '../components/RookLogo'
import { StackedWordmark } from '../components/Wordmark'
import {
  BAD_CODE,
  chooseUsername,
  clearAccountError,
  confirmEmail,
  logOut,
  PASSWORD_MIN,
  preloadAccounts,
  registerWithEmail,
  resendConfirmation,
  resetPasswordWithCode,
  sendPasswordReset,
  setPassword,
  signInWithGoogle,
  signInWithPassword,
  useAccount,
  WRONG_LOGIN,
} from '../lib/account'
import { inApp } from '../lib/install'
import { afterSignIn, navigate, routeFor, usePathname } from '../lib/router'
import { GoogleG, PasswordField, UsernameField } from './auth/fields'
import { Greeter } from './auth/Greeter'
import type { Moment } from './auth/lines'

const RESEND_AFTER = 60
const EXISTS = 'This email already has an account. Log in instead, or reset its password.'
const CONFIRM_FIRST = 'Confirm your email first: enter the code we sent you, or ask for a new one.'

/** A starting username from the account's name or email: what's allowed of it, if enough is. */
function suggestUsername(name: string | undefined): string {
  const base = (name ?? '').replace(/[^A-Za-z0-9_-]/g, '').replace(/^[_-]+/, '').slice(0, 20)
  return base.length >= 3 ? base : ''
}

/** Where to go once signed in: `?next=`, if it's a path on this site. */
const nextPath = () => afterSignIn(location.pathname + location.search)

/** Steps after the first form: the emailed code to confirm an address, and resetting a password. */
type Step = 'form' | 'confirm' | 'forgot' | 'reset'

function CodeInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <input
      className="input auth-code"
      inputMode="numeric"
      autoComplete="one-time-code"
      placeholder="123456"
      aria-label="Code from the email"
      maxLength={10}
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))}
      autoFocus
    />
  )
}

/** Log in, Sign up, confirming an email, passwords and usernames: everything accounts need, on one page. */
export function AuthPage() {
  // As it fades out the address is already the next page's: it stays the form it was.
  const path = usePathname()
  const [pathname, setPathname] = useState(path)
  if (path !== pathname && routeFor(path) === 'auth') setPathname(path)
  const register = pathname.startsWith('/signup')
  const resetLink = pathname.startsWith('/reset-password')
  const { status, username, needsUsername, account, error: accountError } = useAccount()
  const [step, setStep] = useState<Step>('form')
  // Null until typed in: the username step starts from a suggestion.
  const [name, setName] = useState<string | null>(null)
  const [nameOk, setNameOk] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPasswordValue] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [wait, setWait] = useState(0)
  const [passwordSaved, setPasswordSaved] = useState(false)
  // Leaving for Google: only its button says so (the email form's button used to flash "Signing in…").
  const [googling, setGoogling] = useState(false)
  // A username sent: its form stays, busy, until the page has gone.
  const [naming, setNaming] = useState(false)
  // Cassie shuts her eyes for a password, and looks at the form while you fill in the rest.
  const [secret, setSecret] = useState(false)
  const [filling, setFilling] = useState(false)
  const [tries, setTries] = useState(0)

  useEffect(() => preloadAccounts(), [])
  const pickedName = name ?? suggestUsername(account?.name)
  // Signed in, waiting a moment for the username: the form stays, busy, so nothing flashes before we move on.
  const pending = busy || (status === 'signed-in' && !needsUsername && !(resetLink && !passwordSaved))
  // Signed in with a username: on to where you were going (after a new password, if that's why you came).
  const done = status === 'signed-in' && Boolean(username) && (!resetLink || passwordSaved)
  useEffect(() => {
    if (done && !busy) navigate(nextPath(), { replace: true })
  }, [done, busy])
  useEffect(() => {
    if (wait <= 0) return
    const t = setTimeout(() => setWait((w) => w - 1), 1000)
    return () => clearTimeout(t)
  }, [wait])

  const go = (next: Step) => {
    setStep(next)
    setTries(0)
    setCode('')
    // A new password starts empty, not with whatever was typed to sign in.
    if (next === 'reset') setPasswordValue('')
    setError(null)
    setNotice(null)
    clearAccountError()
  }

  /** Runs a request with the form busy; its error (if any) is shown. Returns whether it worked. */
  const run = async (request: () => Promise<string | null>): Promise<boolean> => {
    setBusy(true)
    setError(null)
    setNotice(null)
    clearAccountError()
    const err = await request()
    setBusy(false)
    if (err) {
      setError(err)
      setTries((n) => n + 1)
    }
    return !err
  }

  const google = async () => {
    // On success the page is leaving for Google; only an error comes back here. (In the Android app, Google opens in
    // a Chrome tab, and this comes back when that tab goes: signed in and on your way, or closed.)
    setGoogling(true)
    if (!(await run(signInWithGoogle)) || inApp()) setGoogling(false)
  }

  const submitForm = async (e: FormEvent) => {
    e.preventDefault()
    if (register) {
      if (password.length < PASSWORD_MIN) return
      let result: Awaited<ReturnType<typeof registerWithEmail>> | undefined
      await run(async () => {
        result = await registerWithEmail(email.trim(), password)
        return 'error' in result ? result.error : null
      })
      if (result && 'confirm' in result) {
        go('confirm')
        setWait(RESEND_AFTER)
      } else if (result && 'exists' in result) {
        setError(EXISTS)
      }
    } else {
      let unconfirmed = false
      await run(async () => {
        const result = await signInWithPassword(email.trim(), password)
        unconfirmed = Boolean(result?.unconfirmed)
        return result?.error ?? null
      })
      if (unconfirmed) {
        go('confirm')
        setError(CONFIRM_FIRST)
      }
    }
  }

  const resend = async () => {
    const sent = await run(() => (step === 'confirm' ? resendConfirmation(email.trim()) : sendPasswordReset(email.trim())))
    if (sent) {
      setWait(RESEND_AFTER)
      setNotice('Sent. Check your inbox (and spam).')
    }
  }

  const shown = error ?? accountError
  const wrongLogin = step === 'form' && !register && shown === WRONG_LOGIN
  // Over each form's button, where you're looking; a wrong password says so under its own box.
  const word = shown ? (
    !wrongLogin && (
      <p className="form-error auth-error" role="alert">
        {shown}
      </p>
    )
  ) : (
    notice && <p className="auth-notice">{notice}</p>
  )

  const resendLinks = (
    <p className="auth-links ends">
      <button className="link-btn" onClick={() => void resend()} disabled={busy || wait > 0}>
        {wait > 0 ? `Send again in ${wait}s` : 'Send it again'}
      </button>
      <button className="link-btn" onClick={() => go('form')}>
        {step === 'confirm' ? 'Use a different email' : 'Back to log in'}
      </button>
    </p>
  )

  // Back from Google, on the way to the page you were headed for: nothing to show here.
  if (pathname.startsWith('/auth/google')) return null

  // The Android app, off to Google in a Chrome tab: just that, until the sign-in comes back (or the tab closes).
  const awayAtGoogle = googling && inApp()
  let body: ReactNode
  // What Cassie talks about: the step you're on, or what just went wrong with it.
  let moment: Moment = register ? 'signup' : 'login'
  let happy = false
  if (awayAtGoogle) {
    moment = 'away'
    body = <p className="auth-wait">Logging in with Google…</p>
  } else if (status === 'loading' && !busy) {
    moment = 'loading'
    body = <p className="auth-wait">Logging you in…</p>
  } else if (status === 'signed-in' && resetLink && !(passwordSaved && needsUsername)) {
    // Arrived from the reset email's link: signed in for this one purpose.
    moment = 'newpass'
    body = (
      <>
        <h2>Choose a new password</h2>
        <p className="auth-lead">
          For <strong>{account?.email}</strong>.
        </p>
        <form
          className="auth-form"
          onSubmit={async (e) => {
            e.preventDefault()
            if (password.length >= PASSWORD_MIN && (await run(() => setPassword(password)))) setPasswordSaved(true)
          }}
        >
          <PasswordField value={password} onChange={setPasswordValue} fresh={{ min: PASSWORD_MIN }} label="New password" onHidden={setSecret} />
          {word}
          <button className="btn big primary" disabled={pending || password.length < PASSWORD_MIN}>
            {pending ? 'Saving…' : 'Save password'}
          </button>
        </form>
      </>
    )
  } else if (status === 'signed-in' && (needsUsername || naming)) {
    moment = 'name'
    happy = nameOk
    body = (
      <>
        <h2>Choose a username</h2>
        <p className="auth-lead">
          You’re logged in as <strong>{account?.email}</strong>.
        </p>
        <form
          className="auth-form"
          onSubmit={(e) => {
            e.preventDefault()
            if (!nameOk) return
            setNaming(true)
            void run(() => chooseUsername(pickedName)).then(setNaming)
          }}
        >
          <UsernameField value={pickedName} onChange={setName} onStatus={setNameOk} />
          {word}
          <button className="btn big primary" disabled={pending || !nameOk}>
            {pending ? 'Saving…' : 'Continue'}
          </button>
        </form>
        <p className="auth-links">
          <button className="link-btn" onClick={() => void logOut()}>
            Not you? Log out
          </button>
        </p>
      </>
    )
  } else if (step === 'confirm') {
    moment = 'code'
    body = (
      <>
        <h2>Confirm your email</h2>
        <p className="auth-lead">
          Enter the code sent to <strong>{email.trim()}</strong>, or open the link in that email on this device.
        </p>
        <form
          className="auth-form"
          onSubmit={(e) => {
            e.preventDefault()
            if (code.length >= 6) void run(() => confirmEmail(email.trim(), code))
          }}
        >
          <CodeInput value={code} onChange={setCode} />
          {word}
          <button className="btn big primary" disabled={pending || code.length < 6}>
            {pending ? 'Checking…' : 'Confirm'}
          </button>
        </form>
        {resendLinks}
      </>
    )
  } else if (step === 'forgot') {
    moment = 'forgot'
    body = (
      <>
        <h2>Reset your password</h2>
        <form
          className="auth-form"
          onSubmit={async (e) => {
            e.preventDefault()
            if (await run(() => sendPasswordReset(email.trim()))) {
              go('reset')
              setWait(RESEND_AFTER)
            }
          }}
        >
          <label className="auth-field">
            <span className="auth-label">Email</span>
            <input className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
          </label>
          {word}
          <button className="btn big primary" disabled={pending || !email.trim()}>
            {pending ? 'Sending…' : 'Send code'}
          </button>
        </form>
        <p className="auth-links">
          <button className="link-btn" onClick={() => go('form')}>
            Back to log in
          </button>
        </p>
      </>
    )
  } else if (step === 'reset') {
    moment = 'reset'
    body = (
      <>
        <h2>Choose a new password</h2>
        <p className="auth-lead">
          If <strong>{email.trim()}</strong> has an account, we sent it a code and a link. Use either one.
        </p>
        <form
          className="auth-form"
          onSubmit={(e) => {
            e.preventDefault()
            if (code.length >= 6 && password.length >= PASSWORD_MIN) void run(() => resetPasswordWithCode(email.trim(), code, password))
          }}
        >
          <CodeInput value={code} onChange={setCode} />
          <PasswordField value={password} onChange={setPasswordValue} fresh={{ min: PASSWORD_MIN }} label="New password" onHidden={setSecret} />
          {word}
          <button className="btn big primary" disabled={pending || code.length < 6 || password.length < PASSWORD_MIN}>
            {pending ? 'Saving…' : 'Save and log in'}
          </button>
        </form>
        {resendLinks}
      </>
    )
  } else {
    // Google first: one press for most people. Then email, and the way across to the other form.
    body = (
      <>
        <h2>{register ? 'Sign up' : 'Log in'}</h2>
        <button className="btn big ghost auth-google" onClick={() => void google()} disabled={pending}>
          <GoogleG />
          {googling ? 'Opening Google…' : 'Continue with Google'}
        </button>
        <div className="auth-or" role="separator">
          <span>or</span>
        </div>
        <form className="auth-form" onSubmit={submitForm}>
          <label className="auth-field">
            <span className="auth-label">Email</span>
            <input className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </label>
          <PasswordField
            value={password}
            onChange={setPasswordValue}
            fresh={register ? { min: PASSWORD_MIN } : undefined}
            problem={wrongLogin ? WRONG_LOGIN : undefined}
            onHidden={setSecret}
            aside={
              !register && (
                <button type="button" className="link-btn auth-forgot" onClick={() => go('forgot')}>
                  Forgot password?
                </button>
              )
            }
          />
          {word}
          <button className="btn big primary" disabled={pending || !email.trim() || (register ? password.length < PASSWORD_MIN : !password)}>
            {pending && !googling ? (register ? 'Signing up…' : 'Logging in…') : register ? 'Sign up' : 'Log in'}
          </button>
        </form>
        {register && (
          <p className="auth-fine">
            Your profile will be public. <a href="/privacy">Privacy</a>
          </p>
        )}
        <p className="auth-links">
          {register ? 'Have an account?' : 'New here?'}
          <Link to={`${register ? '/login' : '/signup'}${location.search}`} className="link-btn" onClick={() => go('form')}>
            {register ? 'Log in' : 'Sign up'}
          </Link>
        </p>
      </>
    )
  }
  if (shown && shown !== CONFIRM_FIRST) moment = wrongLogin ? 'wrong' : shown === EXISTS ? 'exists' : shown === BAD_CODE ? 'badcode' : 'trouble'

  return (
    <div className="auth-page">
      <header className="gs">
        <div className="gs-head">
          <Link to="/" className="gs-brand" aria-label="Rookahead home">
            <RookLogo />
            <StackedWordmark />
          </Link>
        </div>
      </header>
      <main className="auth-main">
        <Greeter moment={moment} tries={shown ? tries : 0} busy={busy} mood={secret ? 'shut' : happy ? 'happy' : filling ? 'form' : 'out'} />
        <div className="auth-side">
          <div className="auth-box" onFocus={(e) => setFilling(e.target.matches('input'))} onBlur={() => setFilling(false)}>
            {body}
          </div>
          {status === 'guest' && !awayAtGoogle && (
            <Link to={nextPath()} className="auth-guest">
              Continue as a guest
            </Link>
          )}
        </div>
      </main>
    </div>
  )
}
