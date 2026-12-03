export const PASSWORD_MIN_LENGTH = 8
export const PASSWORD_MAX_LENGTH = 20
export const FULL_NAME_MAX_LENGTH = 120
export const EMAIL_MAX_LENGTH = 254

export type PasswordRule = {
  key: 'length' | 'number' | 'letter' | 'symbol' | 'upper'
  label: string
  test: (value: string) => boolean
}

// Code points, so one emoji counts as one character.
function codePointLength(value: string): number {
  return Array.from(value).length
}

// Unicode property classes, so non-Latin letters and digits are classified correctly.
// A space is not a symbol.
export const PASSWORD_RULES: readonly PasswordRule[] = [
  {
    key: 'length',
    label: `${PASSWORD_MIN_LENGTH} to ${PASSWORD_MAX_LENGTH} characters`,
    test: (v) => {
      const n = codePointLength(v)
      return n >= PASSWORD_MIN_LENGTH && n <= PASSWORD_MAX_LENGTH
    },
  },
  { key: 'number', label: 'At least one number', test: (v) => /\p{Nd}/u.test(v) },
  { key: 'letter', label: 'At least one letter', test: (v) => /\p{L}/u.test(v) },
  { key: 'symbol', label: 'At least one symbol', test: (v) => /[\p{P}\p{S}]/u.test(v) },
  { key: 'upper', label: 'At least one capital letter', test: (v) => /\p{Lu}/u.test(v) },
]

export function failingPasswordRules(value: string): PasswordRule[] {
  return PASSWORD_RULES.filter((rule) => !rule.test(value))
}

export function passwordMeetsPolicy(value: string): boolean {
  return failingPasswordRules(value).length === 0
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Trims and lowercases. Returns null if the value is not a usable email. */
export function normalizeEmail(raw: string): string | null {
  const email = raw.trim().toLowerCase()
  if (email.length === 0 || email.length > EMAIL_MAX_LENGTH) return null
  if (!EMAIL_PATTERN.test(email)) return null
  return email
}