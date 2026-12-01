'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '../lib/supabase'
import styles from './page.module.css'

type PasswordFieldProps = {
  id: string
  label: string
  value: string
  placeholder: string
  autoComplete: 'new-password'
  visible: boolean
  disabled: boolean
  onChange: (value: string) => void
  onToggleVisibility: () => void
}

type FormMessage = {
  type: 'error' | 'success'
  text: string
} | null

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
  autoComplete,
  visible,
  disabled,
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
          className={`${styles.input} ${styles.passwordInput}`}
          type={visible ? 'text' : 'password'}
          value={value}
          placeholder={placeholder}
          autoComplete={autoComplete}
          onChange={(event) => onChange(event.target.value)}
          required
          disabled={disabled}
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

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const cleanFullName = fullName.trim()
    const cleanEmail = email.trim().toLowerCase()

    setMessage(null)

    if (!cleanFullName || !cleanEmail || !password || !confirmPassword) {
      setMessage({ type: 'error', text: 'Please complete all fields.' })
      return
    }

    if (cleanFullName.length > 120) {
      setMessage({ type: 'error', text: 'Full name must be 120 characters or fewer.' })
      return
    }

    if (password.length < 6) {
      setMessage({ type: 'error', text: 'Password must contain at least 6 characters.' })
      return
    }

    if (password !== confirmPassword) {
      setMessage({ type: 'error', text: 'The passwords do not match.' })
      return
    }

    setLoading(true)

    try {
      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: { full_name: cleanFullName },
        },
      })

      if (error) {
        console.error('Supabase registration error:', error)
        setMessage({ type: 'error', text: error.message || 'Registration failed. Please try again.' })
        return
      }

      if (!data.user) {
        setMessage({ type: 'error', text: 'Registration could not be completed. Please try again.' })
        return
      }

      if (data.session) {
        router.push('/dashboard')
        return
      }

      setMessage({
        type: 'success',
        text: 'Your account has been created. Check your email to verify your address, then sign in.',
      })
    } catch (error) {
      console.error('Registration exception:', error)
      setMessage({
        type: 'error',
        text: error instanceof Error ? error.message : 'Registration failed. Please try again.',
      })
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
                className={styles.input}
                type="text"
                value={fullName}
                placeholder="Enter your full name"
                onChange={(event) => setFullName(event.target.value)}
                autoComplete="name"
                maxLength={120}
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
                className={styles.input}
                type="email"
                value={email}
                placeholder="name@company.com"
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
                required
                disabled={loading}
              />
            </div>

            <PasswordField
              id="register-password"
              label="Password"
              value={password}
              placeholder="Create a password"
              autoComplete="new-password"
              visible={showPassword}
              disabled={loading}
              onChange={setPassword}
              onToggleVisibility={() => setShowPassword((current) => !current)}
            />
            <p className={styles.fieldHint}>Use at least 6 characters.</p>

            <PasswordField
              id="register-confirm-password"
              label="Confirm password"
              value={confirmPassword}
              placeholder="Enter your password again"
              autoComplete="new-password"
              visible={showConfirmPassword}
              disabled={loading}
              onChange={setConfirmPassword}
              onToggleVisibility={() => setShowConfirmPassword((current) => !current)}
            />

            {message && (
              <p
                className={`${styles.message} ${message.type === 'success' ? styles.successMessage : styles.errorMessage}`}
                role={message.type === 'error' ? 'alert' : 'status'}
              >
                {message.text}
              </p>
            )}

            <button className={styles.submitButton} type="submit" disabled={loading}>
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
