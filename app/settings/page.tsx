'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { supabase } from '@/app/lib/supabase'
import { apiFetch } from '@/app/lib/api'
import WebPushSettings from '@/app/components/WebPushSettings'

type BusinessSettings = {
  id: string | null
  owner_id: string
  team_id: string | null
  business_name: string
  business_address: string
  business_phone: string
  business_email: string
  terms_and_conditions: string
  logo_url: string | null
  workspace_type: 'personal' | 'team'
  can_edit: boolean
  team_name: string | null
  updated_at: string | null
}

const inputClass = 'crm-input w-full text-sm disabled:cursor-not-allowed disabled:opacity-60'

export default function SettingsPage() {
  const [email, setEmail] = useState('')
  const [fullName, setFullName] = useState('')
  const [savedFullName, setSavedFullName] = useState('')
  const [editingProfileName, setEditingProfileName] = useState(false)
  const [savingProfile, setSavingProfile] = useState(false)
  const [profileError, setProfileError] = useState('')
  const [profileSuccess, setProfileSuccess] = useState('')

  const hasProfileNameChanges = fullName.trim() !== savedFullName

  const [business, setBusiness] = useState<BusinessSettings | null>(null)
  const [businessName, setBusinessName] = useState('')
  const [businessAddress, setBusinessAddress] = useState('')
  const [businessPhone, setBusinessPhone] = useState('')
  const [businessEmail, setBusinessEmail] = useState('')
  const [termsAndConditions, setTermsAndConditions] = useState('')
  const [loadingBusiness, setLoadingBusiness] = useState(true)
  const [savingBusiness, setSavingBusiness] = useState(false)
  const [uploadingLogo, setUploadingLogo] = useState(false)
  const [businessError, setBusinessError] = useState('')
  const [businessSuccess, setBusinessSuccess] = useState('')

  const [facebookLinked, setFacebookLinked] = useState(false)
  const [facebookIdentityCount, setFacebookIdentityCount] = useState(0)
  const [facebookBusy, setFacebookBusy] = useState(false)
  const [identityError, setIdentityError] = useState('')
  const [identitySuccess, setIdentitySuccess] = useState('')

  useEffect(() => {
    let mounted = true

    async function loadProfile() {
      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!mounted || !user) return

      setEmail(user.email || '')

      try {
        // Read the canonical CRM profile through the authenticated backend.
        // This does not depend on browser-side profiles-table RLS policies.
        const response = await apiFetch('/profile/me')
        const profile = await response.json().catch(() => null)
        if (!response.ok) {
          throw new Error(profile?.detail || 'Unable to load your CRM profile name.')
        }

        const profileName = typeof profile?.full_name === 'string' ? profile.full_name.trim() : ''
        const metadataName = user.user_metadata?.full_name
        const fallbackName = typeof metadataName === 'string' ? metadataName.trim() : ''
        const initialName = profileName || fallbackName
        if (mounted) {
          setFullName(initialName)
          setSavedFullName(initialName)
        }
      } catch (error) {
        const metadataName = user.user_metadata?.full_name
        const fallbackName = typeof metadataName === 'string' ? metadataName.trim() : ''
        if (mounted) {
          setFullName(fallbackName)
          setSavedFullName(fallbackName)
          setProfileError(error instanceof Error ? error.message : 'Unable to load your CRM profile name.')
        }
      }

      const {
        data: identityData,
        error: identityLoadError,
      } = await supabase.auth.getUserIdentities()

      if (mounted && !identityLoadError) {
        const identities = identityData?.identities || []
        const hasFacebook = identities.some(
          (identity) => identity.provider === 'facebook'
        )

        setFacebookLinked(hasFacebook)
        setFacebookIdentityCount(identities.length)
      }
    }

    loadProfile()

    return () => {
      mounted = false
    }
  }, [])

  async function saveProfileName() {
    if (savingProfile) return

    const cleanName = fullName.trim()
    if (!cleanName) {
      setProfileError('Please enter your full name.')
      setProfileSuccess('')
      return
    }
    if (cleanName.length > 120) {
      setProfileError('Full name must be 120 characters or fewer.')
      setProfileSuccess('')
      return
    }

    setSavingProfile(true)
    setProfileError('')
    setProfileSuccess('')

    try {
      const response = await apiFetch('/profile/me', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ full_name: cleanName }),
      })
      const data = await response.json().catch(() => null)
      if (!response.ok) {
        throw new Error(data?.detail || 'Unable to save your profile name.')
      }

      const savedName = typeof data?.full_name === 'string' ? data.full_name.trim() : cleanName
      setFullName(savedName)
      setSavedFullName(savedName)
      setEditingProfileName(false)

      // Auth metadata is a fallback only; the profiles row is canonical.
      const { error: metadataError } = await supabase.auth.updateUser({
        data: { full_name: savedName },
      })
      setProfileSuccess(
        metadataError
          ? 'Name saved to your CRM profile. Auth metadata could not be synchronized.'
          : 'Name saved successfully.'
      )
    } catch (error) {
      setProfileError(error instanceof Error ? error.message : 'Unable to save your profile name.')
    } finally {
      setSavingProfile(false)
    }
  }

  useEffect(() => {
    let mounted = true

    async function loadBusinessSettings() {
      setLoadingBusiness(true)
      setBusinessError('')

      try {
        const response = await apiFetch('/business-settings')
        const data = await response.json().catch(() => null)

        if (!response.ok) {
          throw new Error(
            data?.detail || 'Unable to load business settings.'
          )
        }

        if (!mounted) return

        setBusiness(data)
        setBusinessName(data?.business_name || '')
        setBusinessAddress(data?.business_address || '')
        setBusinessPhone(data?.business_phone || '')
        setBusinessEmail(data?.business_email || '')
        setTermsAndConditions(data?.terms_and_conditions || '')
      } catch (error) {
        if (!mounted) return

        setBusinessError(
          error instanceof Error
            ? error.message
            : 'Unable to load business settings.'
        )
      } finally {
        if (mounted) setLoadingBusiness(false)
      }
    }

    loadBusinessSettings()

    return () => {
      mounted = false
    }
  }, [])

  function setTheme(theme: string) {
    localStorage.setItem('theme', theme)
    document.documentElement.setAttribute('data-theme', theme)
  }

  async function saveBusinessSettings() {
    if (!business?.can_edit || savingBusiness) return

    setBusinessError('')
    setBusinessSuccess('')
    setSavingBusiness(true)

    try {
      const response = await apiFetch('/business-settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          business_name: businessName.trim(),
          business_address: businessAddress.trim(),
          business_phone: businessPhone.trim(),
          business_email: businessEmail.trim(),
          terms_and_conditions: termsAndConditions.trim(),
        }),
      })

      const data = await response.json().catch(() => null)

      if (!response.ok) {
        throw new Error(
          data?.detail || 'Unable to save business settings.'
        )
      }

      setBusiness(data)
      setBusinessName(data?.business_name || '')
      setBusinessAddress(data?.business_address || '')
      setBusinessPhone(data?.business_phone || '')
      setBusinessEmail(data?.business_email || '')
      setTermsAndConditions(data?.terms_and_conditions || '')
      setBusinessSuccess('Business details saved successfully.')
    } catch (error) {
      setBusinessError(
        error instanceof Error
          ? error.message
          : 'Unable to save business settings.'
      )
    } finally {
      setSavingBusiness(false)
    }
  }

  async function uploadLogo(file: File) {
    if (!business?.can_edit || uploadingLogo) return

    setBusinessError('')
    setBusinessSuccess('')

    if (file.size > 2 * 1024 * 1024) {
      setBusinessError('Logo must be 2 MB or smaller.')
      return
    }

    const allowed = ['image/png', 'image/jpeg', 'image/webp']
    if (!allowed.includes(file.type)) {
      setBusinessError('Please choose a PNG, JPG, or WEBP image.')
      return
    }

    setUploadingLogo(true)

    try {
      const form = new FormData()
      form.append('file', file)

      const response = await apiFetch('/business-settings/logo', {
        method: 'POST',
        body: form,
      })

      const data = await response.json().catch(() => null)

      if (!response.ok) {
        throw new Error(data?.detail || 'Logo upload failed.')
      }

      setBusiness((current) =>
        current
          ? { ...current, logo_url: data?.logo_url || null }
          : current
      )
      setBusinessSuccess('Business logo updated successfully.')
    } catch (error) {
      setBusinessError(
        error instanceof Error ? error.message : 'Logo upload failed.'
      )
    } finally {
      setUploadingLogo(false)
    }
  }

  async function removeLogo() {
    if (!business?.can_edit || uploadingLogo || !business.logo_url) return

    setBusinessError('')
    setBusinessSuccess('')
    setUploadingLogo(true)

    try {
      const response = await apiFetch('/business-settings/logo', {
        method: 'DELETE',
      })

      const data = await response.json().catch(() => null)

      if (!response.ok) {
        throw new Error(data?.detail || 'Unable to remove logo.')
      }

      setBusiness((current) =>
        current ? { ...current, logo_url: null } : current
      )
      setBusinessSuccess('Business logo removed.')
    } catch (error) {
      setBusinessError(
        error instanceof Error ? error.message : 'Unable to remove logo.'
      )
    } finally {
      setUploadingLogo(false)
    }
  }

  async function linkFacebook() {
    if (facebookBusy) return

    setFacebookBusy(true)
    setIdentityError('')
    setIdentitySuccess('')

    const { data, error } =
      await supabase.auth.linkIdentity({
        provider: 'facebook',
        options: {
          redirectTo:
            `${window.location.origin}/auth/callback?mode=link`,
        },
      })

    if (error) {
      setIdentityError(error.message)
      setFacebookBusy(false)
      return
    }

    if (data?.url) {
      window.location.assign(data.url)
      return
    }

    setFacebookBusy(false)
  }

  async function unlinkFacebook() {
    if (facebookBusy) return
    if (facebookIdentityCount < 2) {
      setIdentityError(
        'Facebook cannot be unlinked while it is your only sign-in identity.'
      )
      return
    }

    setFacebookBusy(true)
    setIdentityError('')
    setIdentitySuccess('')

    try {
      const {
        data: identityData,
        error: identityLoadError,
      } = await supabase.auth.getUserIdentities()

      if (identityLoadError) {
        throw identityLoadError
      }

      const facebookIdentity =
        identityData?.identities?.find(
          (identity) => identity.provider === 'facebook'
        )

      if (!facebookIdentity) {
        setFacebookLinked(false)
        setFacebookIdentityCount(
          identityData?.identities?.length || 0
        )
        return
      }

      const { error } =
        await supabase.auth.unlinkIdentity(facebookIdentity)

      if (error) {
        throw error
      }

      const remaining =
        (identityData?.identities || []).filter(
          (identity) => identity !== facebookIdentity
        )

      setFacebookLinked(false)
      setFacebookIdentityCount(remaining.length)
      setIdentitySuccess(
        'Facebook was unlinked from this CRM account.'
      )
    } catch (error) {
      setIdentityError(
        error instanceof Error
          ? error.message
          : 'Unable to unlink Facebook.'
      )
    } finally {
      setFacebookBusy(false)
    }
  }

  const isReadOnlyTeamMember =
    business?.workspace_type === 'team' && !business.can_edit

  return (
    <div className="crm-page flex min-h-screen" style={{ background: 'var(--bg-main)', color: 'var(--text-primary)' }}>

      <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-10 lg:py-10">
        <div className="mx-auto max-w-6xl space-y-6">
          <div className="mb-8">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
              Workspace preferences
            </p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-[2.1rem]">
              Settings
            </h1>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-[var(--text-muted)]">
              Manage your profile, connected services, notification preferences and invoice defaults from one place.
            </p>
          </div>

          <section className="crm-card rounded-2xl p-5 sm:p-6 lg:p-7">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-lg font-semibold">Account</h2>
                <p className="mt-1 text-sm text-[var(--text-muted)]">
                  Your login account information.
                </p>
              </div>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-[var(--border-soft)] bg-[var(--bg-surface)] px-4 py-3">
                <div className="text-xs uppercase tracking-wide text-[var(--text-soft)]">
                  Login Email
                </div>
                <div className="mt-1 break-all text-sm font-medium text-[var(--text-primary)]">
                  {email || 'Not available'}
                </div>
              </div>

              <div>
                <label htmlFor="profile-full-name" className="mb-2 block text-xs uppercase tracking-wide text-[var(--text-muted)]">
                  Full Name
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="profile-full-name"
                    type="text"
                    value={fullName}
                    onChange={(event) => {
                      setFullName(event.target.value)
                      setProfileError('')
                      setProfileSuccess('')
                    }}
                    maxLength={120}
                    autoComplete="name"
                    disabled={!editingProfileName || savingProfile}
                    placeholder="Enter your full name"
                    className={`${inputClass} min-w-0 flex-1`}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setEditingProfileName(true)
                      setProfileError('')
                      setProfileSuccess('')
                    }}
                    disabled={savingProfile || editingProfileName}
                    aria-label="Edit full name"
                    title="Edit full name"
                    className="crm-button-secondary h-11 w-11 shrink-0 !p-0 text-lg disabled:cursor-default disabled:opacity-50"
                  >
                    ✎
                  </button>
                </div>
              </div>
            </div>

            {profileError && (
              <div role="alert" className="mt-4 rounded-xl border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-4 py-3 text-sm text-[var(--danger)]">
                {profileError}
              </div>
            )}
            {profileSuccess && (
              <div role="status" className="mt-4 rounded-xl border border-[var(--success)]/30 bg-[var(--success-soft)] px-4 py-3 text-sm text-[var(--success)]">
                {profileSuccess}
              </div>
            )}

            <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-[var(--text-soft)]">
                Your name is used to identify you in internal sales-call booking records.
              </p>
              {editingProfileName && (
                <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                {hasProfileNameChanges && <button
                  type="button"
                  onClick={() => void saveProfileName()}
                  disabled={savingProfile || !fullName.trim() || fullName.trim().length > 120}
                  className="crm-button-primary rounded-xl px-5 py-3 text-sm disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {savingProfile ? 'Saving Name…' : 'Save Name'}
                </button>}
                <button
                  type="button"
                  onClick={() => { setFullName(savedFullName); setEditingProfileName(false); setProfileError(''); setProfileSuccess('') }}
                  disabled={savingProfile}
                  className="crm-button-secondary px-4 py-3 text-sm"
                >Cancel</button>
                </div>
              )}
            </div>

            <p className="mt-3 text-xs text-[var(--text-soft)]">
              Login email changes are handled separately from your invoice business email.
            </p>
          </section>

          <section className="crm-card rounded-2xl p-5 sm:p-6 lg:p-7">
            <div className="mb-5">
              <p className="text-xs font-medium uppercase tracking-[0.18em] text-[var(--accent)]">
                Workspace
              </p>
              <h2 className="mt-2 text-xl font-semibold">
                Integrations
              </h2>
              <p className="mt-1 max-w-2xl text-sm leading-6 text-[var(--text-muted)]">
                Connect third-party platforms without leaving the Tynato CRM workspace.
              </p>
            </div>

            <Link
              href="/integrations"
              className="group flex items-center gap-4 rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] p-5 transition hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]"
            >
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-xl font-semibold text-[var(--accent)]">
                ↗
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-semibold">
                    Manage integrations
                  </h3>
                  <span className="rounded-full bg-[var(--success-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--success)]">
                    Meta Ads available
                  </span>
                </div>

                <p className="mt-1 text-sm leading-6 text-[var(--text-muted)]">
                  Open the integrations hub to connect Meta Ads and future marketing platforms.
                </p>
              </div>

              <span className="text-xl text-[var(--accent)] transition group-hover:translate-x-0.5">
                →
              </span>
            </Link>
          </section>

          <WebPushSettings />

          <section className="crm-card rounded-2xl p-5 sm:p-6 lg:p-7">
            <div className="flex flex-col gap-4 border-b border-[var(--border-soft)] pb-5 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-[0.18em] text-[var(--accent)]">
                  Invoice Profile
                </p>
                <h2 className="mt-2 text-xl font-semibold">Your Business</h2>
                <p className="mt-1 max-w-2xl text-sm leading-6 text-[var(--text-muted)]">
                  These details are saved for your workspace and automatically used for future invoices.
                </p>
              </div>

              {business?.workspace_type === 'team' && (
                <div className="rounded-lg border border-[var(--border-soft)] bg-[var(--bg-surface-muted)] px-3 py-2 text-xs text-[var(--text-muted)]">
                  <span className="text-[var(--text-soft)]">Team:</span>{' '}
                  {business.team_name || 'Current team'}
                  {!business.can_edit && (
                    <span className="ml-2 text-[var(--warning)]">View only</span>
                  )}
                </div>
              )}

              {business?.workspace_type === 'personal' && (
                <div className="rounded-lg border border-[var(--border-soft)] bg-[var(--bg-surface-muted)] px-3 py-2 text-xs text-[var(--text-muted)]">
                  Personal workspace
                </div>
              )}
            </div>

            {businessError && (
              <div className="mt-5 rounded-xl border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-4 py-3 text-sm text-[var(--danger)]">
                {businessError}
              </div>
            )}

            {businessSuccess && (
              <div className="mt-5 rounded-xl border border-[var(--success)]/30 bg-[var(--success-soft)] px-4 py-3 text-sm text-[var(--success)]">
                {businessSuccess}
              </div>
            )}

            {loadingBusiness ? (
              <div className="mt-6 space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="h-12 animate-pulse rounded-xl bg-[var(--bg-surface-muted)]" />
                  <div className="h-12 animate-pulse rounded-xl bg-[var(--bg-surface-muted)]" />
                </div>
                <div className="h-28 animate-pulse rounded-xl bg-[var(--bg-surface-muted)]" />
              </div>
            ) : (
              <>
                <div className="mt-6 grid gap-5 sm:grid-cols-2">
                  <div>
                    <label className="mb-2 block text-sm text-[var(--text-muted)]">
                      Business Name
                    </label>
                    <input
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                      disabled={!business?.can_edit || savingBusiness}
                      maxLength={200}
                      placeholder="Your company or business name"
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-sm text-[var(--text-muted)]">
                      Business Phone
                    </label>
                    <input
                      value={businessPhone}
                      onChange={(e) => setBusinessPhone(e.target.value)}
                      disabled={!business?.can_edit || savingBusiness}
                      maxLength={50}
                      placeholder="Business phone number"
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-sm text-[var(--text-muted)]">
                      Business Email
                    </label>
                    <input
                      type="email"
                      value={businessEmail}
                      onChange={(e) => setBusinessEmail(e.target.value)}
                      disabled={!business?.can_edit || savingBusiness}
                      maxLength={320}
                      placeholder="billing@yourcompany.com"
                      className={inputClass}
                    />
                  </div>

                  <div className="rounded-xl border border-[var(--border-soft)] bg-[var(--bg-surface-muted)] px-4 py-3">
                    <div className="text-xs uppercase tracking-wide text-[var(--text-soft)]">
                      Used for
                    </div>
                    <div className="mt-1 text-sm text-[var(--text-primary)]">
                      New invoices only
                    </div>
                    <div className="mt-1 text-xs leading-5 text-[var(--text-soft)]">
                      Existing invoices keep the business information that was saved when they were generated.
                    </div>
                  </div>
                </div>

                <div className="mt-5">
                  <label className="mb-2 block text-sm text-[var(--text-muted)]">
                    Business Address
                  </label>
                  <textarea
                    rows={4}
                    value={businessAddress}
                    onChange={(e) => setBusinessAddress(e.target.value)}
                    disabled={!business?.can_edit || savingBusiness}
                    maxLength={1000}
                    placeholder="Business address"
                    className={`${inputClass} resize-y`}
                  />
                </div>
                <div className="mt-5">
                    <label className="mb-2 block text-sm text-[var(--text-muted)]">
                      Invoice Terms & Conditions
                    </label>

                    <textarea
                      rows={7}
                      value={termsAndConditions}
                      onChange={(e) => setTermsAndConditions(e.target.value)}
                      disabled={!business?.can_edit || savingBusiness}
                      maxLength={5000}
                      placeholder="Example: Payment is due within 30 days. All services are subject to the agreed terms and conditions."
                      className={`${inputClass} resize-y`}
                    />

                    <p className="mt-2 text-xs leading-5 text-[var(--text-soft)]">
                      These terms are automatically included in new invoices. Existing invoices keep the terms that were saved when they were generated.
                    </p>
                  </div>

                <div className="mt-6 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-surface-muted)] p-4 sm:p-5">
                  <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
                    <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-surface-muted)]">
                      {business?.logo_url ? (
                        <img
                          src={business.logo_url}
                          alt="Business logo"
                          className="h-full w-full object-contain bg-white p-2"
                        />
                      ) : (
                        <div className="text-center text-xs leading-5 text-[var(--text-soft)]">
                          No logo
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <h3 className="text-sm font-semibold">Business Logo</h3>
                      <p className="mt-1 text-xs leading-5 text-[var(--text-muted)]">
                        Add the logo that should appear on new invoices. PNG, JPG, or WEBP up to 2 MB.
                      </p>

                      {business?.can_edit && (
                        <div className="mt-4 flex flex-wrap gap-2">
                          <label className="inline-flex cursor-pointer items-center rounded-lg border border-[var(--border-soft)] px-4 py-2.5 text-sm font-medium transition hover:bg-[var(--bg-surface-muted)] has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50">
                            {uploadingLogo ? 'Uploading…' : 'Choose Logo'}
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              className="sr-only"
                              disabled={uploadingLogo}
                              onChange={(e) => {
                                const file = e.target.files?.[0]
                                if (file) uploadLogo(file)
                                e.currentTarget.value = ''
                              }}
                            />
                          </label>

                          {business.logo_url && (
                            <button
                              type="button"
                              onClick={removeLogo}
                              disabled={uploadingLogo}
                              className="rounded-lg border border-[var(--danger)]/30 px-4 py-2.5 text-sm font-medium text-[var(--danger)] transition hover:bg-[var(--danger-soft)] disabled:opacity-50"
                            >
                              Remove Logo
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="mt-6 flex flex-col gap-3 border-t border-[var(--border-soft)] pt-6 sm:flex-row sm:items-center sm:justify-between">
                  {isReadOnlyTeamMember ? (
                    <p className="text-xs leading-5 text-[var(--warning)]">
                      You can view this team's business information, but only the team owner can edit it.
                    </p>
                  ) : (
                    <p className="text-xs leading-5 text-[var(--text-soft)]">
                      Changes here affect the default business information used for future invoices.
                    </p>
                  )}

                  {business?.can_edit && (
                    <button
                      type="button"
                      onClick={saveBusinessSettings}
                      disabled={savingBusiness || uploadingLogo}
                      className="crm-button-primary rounded-xl px-5 py-3 text-sm disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {savingBusiness ? 'Saving…' : 'Save Business Details'}
                    </button>
                  )}
                </div>
              </>
            )}
          </section>

      <section className="crm-card rounded-2xl p-5 sm:p-6 lg:p-7">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.18em] text-[var(--accent)]">
            Security
          </p>
          <h2 className="mt-2 text-xl font-semibold">Connected identities</h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-[var(--text-muted)]">
            Add Facebook as a sign-in identity for this same Tynato CRM account.
            This does not grant Meta Ads permissions.
          </p>
        </div>

        <div className="mt-5 flex flex-col gap-4 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-surface-muted)] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#1877F2] text-base font-bold text-white">
              f
            </div>

            <div>
              <p className="text-sm font-semibold">Facebook</p>
              <p className="text-xs text-[var(--text-muted)]">
                {facebookLinked
                  ? 'Linked to this CRM account'
                  : 'Not linked'}
              </p>
            </div>
          </div>

          {facebookLinked ? (
            <button
              type="button"
              onClick={unlinkFacebook}
              disabled={facebookBusy || facebookIdentityCount < 2}
              className="rounded-xl border border-[var(--border-soft)] px-4 py-2.5 text-sm font-semibold transition hover:bg-[var(--bg-surface-muted)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {facebookBusy ? 'Updating…' : 'Unlink Facebook'}
            </button>
          ) : (
            <button
              type="button"
              onClick={linkFacebook}
              disabled={facebookBusy}
              className="crm-button-primary rounded-xl px-4 py-2.5 text-sm disabled:cursor-not-allowed disabled:opacity-50"
            >
              {facebookBusy ? 'Opening Facebook…' : 'Link Facebook'}
            </button>
          )}
        </div>

        {facebookIdentityCount === 1 && facebookLinked && (
          <p className="mt-3 text-xs leading-5 text-[var(--warning)]">
            Facebook cannot be unlinked while it is your only sign-in identity.
          </p>
        )}

        {identityError && (
          <div className="mt-4 rounded-xl border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-4 py-3 text-sm text-[var(--danger)]">
            {identityError}
          </div>
        )}

        {identitySuccess && (
          <div className="mt-4 rounded-xl border border-[var(--success)]/30 bg-[var(--success-soft)] px-4 py-3 text-sm text-[var(--success)]">
            {identitySuccess}
          </div>
        )}
      </section>

          <section className="crm-card rounded-2xl p-5 sm:p-6 lg:p-7">
            <h2 className="text-lg font-semibold">Appearance</h2>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              Choose how Tynato CRM looks on this device.
            </p>

            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => setTheme('midnight')}
                className="crm-card w-full px-4 py-4 text-left transition hover:-translate-y-0.5 hover:border-[var(--accent)]"
              >
                <div className="text-base font-semibold">🌙 Midnight</div>
                <div className="mt-1 text-xs text-[var(--text-soft)]">Dark interface</div>
              </button>

              <button
                type="button"
                onClick={() => setTheme('cloud')}
                className="crm-card w-full px-4 py-4 text-left transition hover:-translate-y-0.5 hover:border-[var(--accent)]"
              >
                <div className="text-base font-semibold">☁ Cloud</div>
                <div className="mt-1 text-xs text-[var(--text-soft)]">Light interface</div>
              </button>

              <button
                type="button"
                onClick={() => setTheme('violet')}
                className="crm-card w-full px-4 py-4 text-left transition hover:-translate-y-0.5 hover:border-[var(--accent)]"
              >
                <div className="text-base font-semibold">🟣 Violet</div>
                <div className="mt-1 text-xs text-[var(--text-soft)]">Violet accent</div>
              </button>
            </div>
          </section>
        </div>
      </main>
    </div>
  )
}
