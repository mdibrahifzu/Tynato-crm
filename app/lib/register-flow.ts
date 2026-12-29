export type RegistrationOutcome =
  | { kind: 'signed_in' }
  | { kind: 'check_email' }
  | { kind: 'error'; message: string }

export const REGISTRATION_SUCCESS_MESSAGE =
  'Your account has been created. Check your email to verify your address, then sign in.'

export const REGISTRATION_GENERIC_ERROR = 'Registration failed. Please try again.'

type SignUpResult = {
  data: {
    user: { identities?: unknown[] | null } | null
    session: unknown | null
  }
  error: { code?: string; status?: number } | null
}

/**
 * Maps a Supabase signUp result to a UI outcome. Never returns raw provider text,
 * and gives an existing email the same response as a new one.
 */
export function interpretSignUp(result: SignUpResult): RegistrationOutcome {
  if (result.error) {
    const code = result.error.code ?? ''

    if (result.error.status === 429 || code.includes('rate_limit')) {
      return { kind: 'error', message: 'Too many attempts. Wait a few minutes, then try again.' }
    }
    if (code === 'weak_password') {
      return { kind: 'error', message: 'That password does not meet the security requirements.' }
    }
    if (code === 'email_address_invalid') {
      return { kind: 'error', message: 'Enter a valid email address.' }
    }
    // Existing account: answer exactly like a new sign-up so emails cannot be probed.
    if (code === 'user_already_exists' || code === 'email_exists') {
      return { kind: 'check_email' }
    }
    return { kind: 'error', message: REGISTRATION_GENERIC_ERROR }
  }

  if (!result.data.user) {
    return { kind: 'error', message: REGISTRATION_GENERIC_ERROR }
  }

  // With email confirmation on, Supabase returns an empty identities array for an existing email.
  const identities = result.data.user.identities
  if (Array.isArray(identities) && identities.length === 0) {
    return { kind: 'check_email' }
  }

  if (result.data.session) {
    return { kind: 'signed_in' }
  }

  return { kind: 'check_email' }
}

/** Accepts only https URLs, or http to localhost for development. Anything else is dropped. */
export function safeRedirectUrl(raw: string | undefined): string | undefined {
  if (!raw) return undefined
  try {
    const url = new URL(raw)
    if (url.protocol === 'https:') return url.toString()
    if (url.protocol === 'http:' && (url.hostname === 'localhost' || url.hostname === '127.0.0.1')) {
      return url.toString()
    }
  } catch {
    return undefined
  }
  return undefined
}

export function buildSignUpOptions(fullName: string, redirectTo?: string) {
  const safe = safeRedirectUrl(redirectTo)
  return {
    data: { full_name: fullName },
    ...(safe ? { emailRedirectTo: safe } : {}),
  }
}