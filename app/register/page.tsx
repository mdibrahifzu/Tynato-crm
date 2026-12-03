'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '../lib/supabase'
import {
  FULL_NAME_MAX_LENGTH,
  PASSWORD_MAX_LENGTH,
  PASSWORD_RULES,
  failingPasswordRules,
  normalizeEmail,
  passwordMeetsPolicy,
} from '../lib/password-policy'
import styles from './page.module.css'

const API_URL = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/+$/, '')

type PasswordFieldProps = {
  id: string
  label: string
  value: string
  placeholder: string
  visible: boolean
  disabled: boolean
  invalid: boolean
  describedBy?: string
  onChange: (value: string) => void
  onToggleVisibility: () => void
}

type FormMessage = { type: 'error' | 'success'; text: string } | null

function PasswordVisibilityIcon({ visible }: { visible: boolean }) {
  return visible ? (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 3l18 18" />
      <path d="M10.6 10.6a2 2 0 002.8 2.8" />
      <path d="M9.9 5.2A11.7 11.7 0 0112 5c5.1 0 8.8 4.1 10 7-.4 1-1.2 2.2-2.3 3.3" />
      <path d="M6.2 6.2C3.9 7.6 2.5 9.7 2 12c1.2 2.9 4.9 7 10 7 1.2 0 2.3-.2 3.3-.6" />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  )
}

function PasswordField({
  id,
  label,
  value,
  placeholder,
  visible,
  disabled,
  invalid,
  describedBy,
  onChange,
  onToggleVisibility,
}: PasswordFieldProps) {
  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={id}>
        {label}
      </label>

      <div className={styles.passwordInputWrap}>
        <input
          id={id}
          name={id}
          className={`${styles.input} ${styles.passwordInput}`}
          type={visible ? 'text' : 'password'}
          value={value}
          placeholder={placeholder}
          autoComplete="new-password"
          onChange={(event) => onChange(event.target.value)}
          maxLength={PASSWORD_MAX_LENGTH}
          required
          disabled={disabled}
          aria-invalid={invalid}
          aria-describedby={describedBy}
        />

        <button
          className={styles.visibilityButton}
          type="button"
          onClick={onToggleVisibility}
          disabled={disabled}
          aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          aria-pressed={visible}
          title={visible ? 'Hide password' : 'Show password'}
        >
          <PasswordVisibilityIcon visible={visible} />
        </button>
      </div>
    </div>
  )
}

export default function RegisterPage() {
  const router = useRouter()

  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState<FormMessage>(null)

  // Recomputed on every keystroke.
  const cleanName = fullName.trim()
  const nameValid = cleanName.length > 0 && cleanName.length <= FULL_NAME_MAX_LENGTH
  const emailValid = normalizeEmail(email) !== null
  const passwordOk = passwordMeetsPolicy(password)
  const confirmTyped = confirmPassword.length > 0
  const confirmMatch = confirmTyped && confirmPassword === password
  const confirmMismatch = confirmTyped && !confirmMatch

  const canSubmit = !loading && nameValid && emailValid && passwordOk && confirmMatch

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (loading) return

    setMessage(null)

    // Submit can fire from the keyboard even when the button is disabled, so every check runs again.
    const cleanEmail = normalizeEmail(email)

    if (!cleanName || !cleanEmail || !password || !confirmPassword) {
      setMessage({ type: 'error', text: 'Please complete all fields.' })
      return
    }

    if (cleanName.length > FULL_NAME_MAX_LENGTH) {
      setMessage({ type: 'error', text: `Full name must be ${FULL_NAME_MAX_LENGTH} characters or fewer.` })
      return
    }

    if (!cleanEmail) {
      setMessage({ type: 'error', text: 'Enter a valid email address.' })
      return
    }

    const missing = failingPasswordRules(password)
    if (missing.length > 0) {
      setMessage({
        type: 'error',
        text: `Password must include: ${missing.map((rule) => rule.label.toLowerCase()).join(', ')}.`,
      })
      return
    }

    if (password !== confirmPassword) {
      setMessage({ type: 'error', text: 'The passwords do not match.' })
      return
    }

    if (!API_URL) {
      setMessage({ type: 'error', text: 'Registration is not configured. Please contact support.' })
      return
    }

    setLoading(true)

    try {
      // The backend validates the rules again and creates the account. The password is never logged.
      const response = await fetch(`${API_URL}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ full_name: cleanName, email: cleanEmail, password }),
      })

      if (!response.ok) {
        const body = await response.json().catch(() => null)
        const detail = body?.detail
        const text =
          typeof detail === 'string'
            ? detail
            : typeof detail?.message === 'string'
              ? detail.message
              : 'Registration failed. Please try again.'
        setMessage({ type: 'error', text })
        return
      }

      // Account exists and is confirmed. Sign in with the normal login path.
      const { error } = await supabase.auth.signInWithPassword({ email: cleanEmail, password })

      if (error) {
        setMessage({
          type: 'success',
          text: 'Your account has been created. Sign in to continue.',
        })
        return
      }

      router.replace('/dashboard')
    } catch (error) {
      console.error('Registration request failed:', error instanceof Error ? error.name : 'unknown')
      setMessage({ type: 'error', text: 'Registration failed. Please try again.' })
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className={styles.page}>
      <section className={styles.introPanel} aria-label="About Tynato CRM">
        <div className={styles.brand}>
          <span className={styles.brandMark} aria-hidden="true">T</span>
          <span className={styles.brandName}>Tynato</span>
          <span className={styles.brandDescriptor}>Customer relationship management</span>
        </div>

        <div className={styles.introContent}>
          <p className={styles.eyebrow}>A more organised way to work</p>
          <h1>Keep customer work clear, connected and moving.</h1>
          <p className={styles.introText}>
            Bring leads, follow-ups and customer conversations into one practical workspace for your team.
          </p>
        </div>

        <p className={styles.panelFooter}>TY NATO CRM <span>Workspace access</span></p>
      </section>

      <section className={styles.formPanel} aria-labelledby="register-heading">
        <div className={styles.formCard}>
          <p className={styles.formEyebrow}>Get started</p>
          <h2 className={styles.formTitle} id="register-heading">Create your account</h2>
          <p className={styles.formDescription}>
            Enter your details to set up access to your Tynato workspace.
          </p>

          <form className={styles.form} onSubmit={handleSubmit} noValidate>
            <div className={styles.field}>
              <label className={styles.label} htmlFor="register-full-name">
                Full name
              </label>
              <input
                id="register-full-name"
                name="fullName"
                className={styles.input}
                type="text"
                value={fullName}
                placeholder="Enter your full name"
                onChange={(event) => setFullName(event.target.value)}
                autoComplete="name"
                maxLength={FULL_NAME_MAX_LENGTH}
                required
                disabled={loading}
              />
            </div>

            <div className={styles.field}>
              <label className={styles.label} htmlFor="register-email">
                Work email
              </label>
              <input
                id="register-email"
                name="email"
                className={styles.input}
                type="email"
                value={email}
                placeholder="name@company.com"
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                required
                disabled={loading}
                aria-invalid={email.length > 0 && !emailValid}
              />
            </div>

            <PasswordField
              id="register-password"
              label="Password"
              value={password}
              placeholder="Create a password"
              visible={showPassword}
              disabled={loading}
              invalid={password.length > 0 && !passwordOk}
              describedBy="password-requirements"
              onChange={setPassword}
              onToggleVisibility={() => setShowPassword((current) => !current)}
            />

            <ul id="password-requirements" className={styles.requirements} aria-label="Password requirements">
              {PASSWORD_RULES.map((rule) => {
                const met = rule.test(password)
                return (
                  <li key={rule.key} className={met ? styles.requirementMet : styles.requirementPending}>
                    <span className={styles.requirementMark} aria-hidden="true">
                      {met ? '✓' : '○'}
                    </span>
                    {rule.label}
                  </li>
                )
              })}
            </ul>

            <PasswordField
              id="register-confirm-password"
              label="Confirm password"
              value={confirmPassword}
              placeholder="Enter your password again"
              visible={showConfirmPassword}
              disabled={loading}
              invalid={confirmMismatch}
              describedBy="password-match"
              onChange={setConfirmPassword}
              onToggleVisibility={() => setShowConfirmPassword((current) => !current)}
            />

            <p
              id="password-match"
              className={
                confirmMismatch ? styles.mismatchText : confirmMatch ? styles.matchText : styles.matchHidden
              }
              aria-live="polite"
            >
              {confirmMismatch ? 'The passwords do not match.' : confirmMatch ? 'Passwords match.' : ''}
            </p>

            {message && (
              <p
                className={`${styles.message} ${message.type === 'success' ? styles.successMessage : styles.errorMessage}`}
                role={message.type === 'error' ? 'alert' : 'status'}
              >
                {message.text}
              </p>
            )}

            <button className={styles.submitButton} type="submit" disabled={!canSubmit}>
              {loading ? 'Creating account…' : 'Create account'}
            </button>
          </form>

          <p className={styles.loginPrompt}>
            Already have an account?{' '}
            <button type="button" onClick={() => router.push('/login')}>
              Sign in
            </button>
          </p>

          <p className={styles.securityNote}>Your workspace access is protected.</p>
        </div>
      </section>
    </main>
  )
}