'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '../lib/supabase'
import { getAppSession } from '../lib/api'

export default function LoginPage() {
  const router = useRouter()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')

  async function login(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()

    if (loading) return

    const cleanEmail = email.trim().toLowerCase()
    const emailInput = e.currentTarget.elements.namedItem('email')

    if (!cleanEmail || !password) {
      setErrorMessage('Enter your work email and password to continue.')
      return
    }

    if (emailInput instanceof HTMLInputElement && !emailInput.validity.valid) {
      setErrorMessage('Enter a valid email address.')
      return
    }

    setLoading(true)
    setErrorMessage('')

    try {
      // Remove a stale local session before signing in with the supplied account.
      await supabase.auth.signOut({ scope: 'local' })

      const { data, error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      })

      if (error) {
        setErrorMessage(error.message)
        return
      }

      if (!data.session?.access_token) {
        setErrorMessage('Sign-in did not return an active session. Please try again.')
        return
      }

      // Keep the existing role-based destination logic unchanged.
      let destination = '/dashboard'

      try {
        const session = await getAppSession()

        if (session.is_super_admin) {
          destination = '/super-admin'
        } else if (session.is_sales_scheduler) {
          destination = '/sales-scheduling'
        }
      } catch (sessionError) {
        // The dashboard's API guards remain responsible for protecting its data.
        console.error('Session lookup failed:', sessionError)
      }

      router.replace(destination)
    } catch (error) {
      console.error('Login error:', error)
      setErrorMessage(
        error instanceof Error ? error.message : 'Sign-in failed. Please try again.',
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="tynato-login min-h-[100svh] bg-[#f5f6f8] text-slate-900">
      <div className="grid min-h-[100svh] lg:grid-cols-[minmax(0,0.94fr)_minmax(0,1.06fr)]">
        {/* Brand panel */}
        <aside className="relative hidden min-h-[100svh] flex-col justify-between overflow-hidden bg-[#142338] px-12 py-10 text-white lg:flex xl:px-[4.5rem] xl:py-12">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse at 18% 78%, rgba(39, 105, 154, 0.22), transparent 42%), radial-gradient(ellipse at 88% 12%, rgba(74, 105, 143, 0.16), transparent 38%)',
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 w-px bg-white/10"
          />

          <div className="relative z-10 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-white/[0.08] text-lg font-semibold tracking-tight">
              T
            </div>
            <div>
              <div className="text-[17px] font-semibold tracking-[0.01em]">Tynato</div>
              <div className="mt-1 text-[9px] font-semibold uppercase tracking-[0.2em] text-slate-300">
                Customer relationship management
              </div>
            </div>
          </div>

          <div className="relative z-10 max-w-[570px] py-16">
            <div className="mb-7 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-300">
              <span className="h-px w-8 bg-sky-400" />
              Your workspace, connected
            </div>
            <h1 className="max-w-[540px] text-[clamp(2.65rem,4.2vw,4.25rem)] font-semibold leading-[1.08] tracking-[-0.045em] text-white">
              Keep every customer conversation moving.
            </h1>
            <p className="mt-7 max-w-[440px] text-[15px] leading-7 text-slate-300">
              Manage leads, follow-ups and your team’s daily work from one clear workspace.
            </p>

            <div className="mt-10 flex items-center gap-3 text-sm text-slate-300">
              <span className="flex items-center gap-1" aria-hidden="true">
                <span className="h-2 w-2 rounded-full bg-sky-300" />
                <span className="h-2 w-2 rounded-full bg-emerald-300" />
              </span>
              <span>Everything important, easier to follow.</span>
            </div>
          </div>

          <div className="relative z-10 flex items-center justify-between border-t border-white/10 pt-5 text-[11px] font-medium tracking-wide text-slate-400">
            <span>TYNATO CRM</span>
            <span>Workspace sign-in</span>
          </div>
        </aside>

        {/* Sign-in panel */}
        <section className="flex min-h-[100svh] items-center justify-center px-5 py-9 sm:px-8 lg:px-12 xl:px-16">
          <div className="w-full max-w-[430px]">
            <div className="mb-12 flex items-center gap-3 lg:hidden">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#142338] text-base font-semibold text-white">
                T
              </div>
              <div>
                <div className="text-base font-semibold tracking-tight text-slate-900">Tynato</div>
                <div className="mt-0.5 text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                  CRM workspace
                </div>
              </div>
            </div>

            <header className="mb-9">
              <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.2em] text-blue-700">
                Welcome back
              </p>
              <h2 className="text-[32px] font-semibold leading-[1.15] tracking-[-0.035em] text-slate-950 sm:text-[36px]">
                Sign in to Tynato
              </h2>
              <p className="mt-3 max-w-[390px] text-[14px] leading-6 text-slate-600">
                Use your work email and password to continue to your CRM workspace.
              </p>
            </header>

            <form onSubmit={login} className="space-y-5" noValidate>
              <div>
                <label
                  htmlFor="login-email"
                  className="mb-2 block text-[13px] font-semibold text-slate-800"
                >
                  Work email
                </label>
                <input
                  id="login-email"
                  name="email"
                  type="email"
                  value={email}
                  placeholder="you@company.com"
                  onChange={(e) => {
                    setEmail(e.target.value)
                    if (errorMessage) setErrorMessage('')
                  }}
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  required
                  disabled={loading}
                  aria-invalid={Boolean(errorMessage)}
                  aria-describedby={errorMessage ? 'login-error' : undefined}
                  className="tynato-login-input h-[50px] w-full rounded-[9px] border px-4 text-[14px] outline-none transition placeholder:text-slate-400 hover:border-slate-400 focus:border-blue-600 focus:ring-[3px] focus:ring-blue-600/10 disabled:cursor-not-allowed disabled:opacity-70"
                  style={{
                    backgroundColor: '#ffffff',
                    color: '#172033',
                    borderColor: '#d6dce5',
                    colorScheme: 'light',
                  }}
                />
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="mb-2 block text-[13px] font-semibold text-slate-800"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="login-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    placeholder="Enter your password"
                    onChange={(e) => {
                      setPassword(e.target.value)
                      if (errorMessage) setErrorMessage('')
                    }}
                    autoComplete="current-password"
                    required
                    disabled={loading}
                    aria-invalid={Boolean(errorMessage)}
                    aria-describedby={errorMessage ? 'login-error' : undefined}
                    className="tynato-login-input tynato-password-input h-[50px] w-full rounded-[9px] border py-3 pl-4 pr-12 text-[14px] outline-none transition placeholder:text-slate-400 hover:border-slate-400 focus:border-blue-600 focus:ring-[3px] focus:ring-blue-600/10 disabled:cursor-not-allowed disabled:opacity-70"
                    style={{
                      backgroundColor: '#ffffff',
                      color: '#172033',
                      borderColor: '#d6dce5',
                      colorScheme: 'light',
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((visible) => !visible)}
                    disabled={loading}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    aria-pressed={showPassword}
                    className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-[9px] text-slate-500 transition hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 disabled:cursor-not-allowed"
                  >
                    {showPassword ? (
                      <svg
                        viewBox="0 0 24 24"
                        className="h-[19px] w-[19px]"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.7"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M3 3l18 18" />
                        <path d="M10.6 10.6a2 2 0 002.8 2.8" />
                        <path d="M9.9 5.2A10.8 10.8 0 0112 5c5.2 0 8.7 4.7 9.5 6-.3.5-1.2 1.8-2.8 3.1M6.2 6.2C3.8 7.7 2.7 10 2.5 11c.8 1.3 4.3 8 9.5 8 1 0 1.9-.2 2.7-.6" />
                      </svg>
                    ) : (
                      <svg
                        viewBox="0 0 24 24"
                        className="h-[19px] w-[19px]"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.7"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M2.5 12s3.5-7 9.5-7 9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7z" />
                        <circle cx="12" cy="12" r="2.6" />
                      </svg>
                    )}
                  </button>
                </div>
              </div>

              {errorMessage && (
                <div
                  id="login-error"
                  role="alert"
                  className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-[13px] leading-5 text-rose-700"
                >
                  <svg
                    viewBox="0 0 20 20"
                    className="mt-0.5 h-4 w-4 shrink-0"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    aria-hidden="true"
                  >
                    <circle cx="10" cy="10" r="7.5" />
                    <path d="M10 6.5v4M10 13.5h.01" strokeLinecap="round" />
                  </svg>
                  <span>{errorMessage}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="flex h-[50px] w-full items-center justify-center gap-2 rounded-[9px] bg-[#2452d6] px-4 text-[14px] font-semibold text-white shadow-[0_2px_5px_rgba(25,61,150,0.16)] transition hover:bg-[#1d46bd] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-600/20 disabled:cursor-not-allowed disabled:opacity-65"
              >
                {loading && (
                  <span
                    aria-hidden="true"
                    className="h-4 w-4 animate-spin rounded-full border-2 border-white/35 border-t-white"
                  />
                )}
                {loading ? 'Signing in…' : 'Sign in'}
              </button>

              <p className="pt-2 text-center text-[13px] text-slate-600">
                New to Tynato?{' '}
                <button
                  type="button"
                  onClick={() => router.push('/register')}
                  disabled={loading}
                  className="font-semibold text-blue-700 underline-offset-4 transition hover:text-blue-900 hover:underline focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/30 disabled:cursor-not-allowed"
                >
                  Create an account
                </button>
              </p>
            </form>

            <div className="mt-12 border-t border-slate-200 pt-5 text-center text-[11px] text-slate-400">
              Secure access to your Tynato workspace
            </div>
          </div>
        </section>
      </div>

      {/* Hide Edge's built-in password reveal control; the form provides one accessible toggle. */}
      <style >{`
        .tynato-login .tynato-login-input {
          background-color: #ffffff !important;
          color: #053920 !important;
          border: 1px solid #d6dce5 !important;
          color-scheme: light;
        }

        .tynato-login .tynato-login-input::placeholder {
          color: #94a3b8 !important;
          opacity: 1;
        }

        .tynato-login .tynato-login-input:focus {
          border-color: #2452d6 !important;
          box-shadow: 0 0 0 3px rgba(36, 82, 214, 0.10);
          outline: none;
        }

        .tynato-login .tynato-login-input:-webkit-autofill,
        .tynato-login .tynato-login-input:-webkit-autofill:hover,
        .tynato-login .tynato-login-input:-webkit-autofill:focus,
        .tynato-login .tynato-login-input:-webkit-autofill:active {
          -webkit-box-shadow: 0 0 0 1000px #ffffff inset !important;
          -webkit-text-fill-color: #172033 !important;
          caret-color: #172033;
        }

        .tynato-password-input::-ms-reveal,
        .tynato-password-input::-ms-clear {
          display: none;
        }

        .tynato-password-input::-webkit-credentials-auto-fill-button {
          visibility: hidden;
          display: none !important;
          pointer-events: none;
        }
      `}</style>
    </main>
  )
}
