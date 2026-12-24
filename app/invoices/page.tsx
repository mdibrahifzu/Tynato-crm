'use client'

import { FormEvent, useEffect, useMemo, useState } from 'react'
import { apiFetch } from '@/app/lib/api'
import { LeadPicker, type LeadOption } from '@/app/components/leads/LeadPicker'
import styles from './page.module.css'
import { loadBusinessSettings } from '@/app/lib/business-settings'
import InvoiceHistory from './InvoiceHistory'
type InvoiceItem = {
  name: string
  quantity: string
  unit_cost: string
}

function formatLocalDate(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function today() {
  return formatLocalDate(new Date())
}

function dueDateDefault() {
  const date = new Date()
  date.setDate(date.getDate() + 7)
  return formatLocalDate(date)
}

function money(amount: number, currency: string) {
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    }).format(amount)
  } catch {
    return `${currency} ${amount.toFixed(2)}`
  }
}

const inputClass = styles.input
const labelClass = styles.label

function Section({
  title,
  description,
  children,
}: {
  title: string
  description?: string
  children: React.ReactNode
}) {
  return (
    <section className={`${styles.section} rounded-2xl border p-5 shadow-sm sm:p-6`}>
      <div className="mb-5">
        <h2 className={`${styles.sectionTitle} text-base font-semibold tracking-tight`}>
          {title}
        </h2>
        {description && (
          <p className={`${styles.sectionDescription} mt-1 text-xs leading-5`}>
            {description}
          </p>
        )}
      </div>
      {children}
    </section>
  )
}

function Field({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <div className="min-w-0">
      <label className={labelClass}>{label}</label>
      {children}
    </div>
  )
}

export default function InvoicesPage() {
  const [tab, setTab] = useState<'create' | 'history'>('create')
  const [customLead, setCustomLead] = useState<LeadOption | null>(null)
  const [customerMode, setCustomerMode] = useState<'lead' | 'custom'>('lead')

  const [customerName, setCustomerName] = useState('')
  const [companyName, setCompanyName] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')
  const [customerEmail, setCustomerEmail] = useState('')
  const [billingAddress, setBillingAddress] = useState('')

  const [businessName, setBusinessName] = useState('Tynato CRM')
  const [businessAddress, setBusinessAddress] = useState('Chennai, India')
  const [businessPhone, setBusinessPhone] = useState('')
  const [businessEmail, setBusinessEmail] = useState('')
  const [logoUrl, setLogoUrl] = useState('')
  const [businessSettingsLoading, setBusinessSettingsLoading] = useState(true)

  const [invoiceNumber, setInvoiceNumber] = useState('')
  const [invoiceDate, setInvoiceDate] = useState(today())
  const [dueDate, setDueDate] = useState(dueDateDefault())
  const [currency, setCurrency] = useState('INR')
  const [paymentTerms, setPaymentTerms] = useState('')
  const [purchaseOrder, setPurchaseOrder] = useState('')

  const [taxTitle, setTaxTitle] = useState('GST')
  const [taxPercent, setTaxPercent] = useState('')
  const [notes, setNotes] = useState('')

  const [items, setItems] = useState<InvoiceItem[]>([
    { name: '', quantity: '', unit_cost: '' },
  ])

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    let active = true
    setBusinessSettingsLoading(true)

    loadBusinessSettings()
      .then((data) => {
        if (!active) return
        setBusinessName(data.business_name || '')
        setBusinessAddress(data.business_address || '')
        setBusinessPhone(data.business_phone || '')
        setBusinessEmail(data.business_email || '')
        setLogoUrl(data.logo_url || '')
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load business settings.')
        }
      })
      .finally(() => {
        if (active) setBusinessSettingsLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  const handleLeadSelect = (lead: LeadOption | null) => {
    setCustomLead(lead)

    if (!lead) {
      setCustomerName('')
      setCustomerPhone('')
      setCustomerEmail('')
      setBillingAddress('')
      return
    }

    setCustomerName(lead.full_name || '')
    setCustomerPhone(lead.phone_number?.replace(/^p:/i, '') || '')
    setCustomerEmail(lead.email || '')
    setBillingAddress(lead.project_location || '')
  }

  const subtotal = useMemo(() => {
    return items.reduce((sum, item) => {
      const quantity = Math.max(0, Number(item.quantity) || 0)
      const cost = Math.max(0, Number(item.unit_cost) || 0)
      return sum + quantity * cost
    }, 0)
  }, [items])

  const safeTaxPercent = useMemo(() => {
    const value = Number(taxPercent)

    if (!Number.isFinite(value)) return 0

    return Math.min(100, Math.max(0, value))
  }, [taxPercent])

  const taxAmount = subtotal * (safeTaxPercent / 100)
  const total = subtotal + taxAmount

  const updateItem = (
    index: number,
    field: keyof InvoiceItem,
    value: string
  ) => {
    setItems((current) =>
      current.map((item, itemIndex) =>
        itemIndex === index
          ? { ...item, [field]: value }
          : item
      )
    )
  }

  const addItem = () => {
    setItems((current) => [
      ...current,
      { name: '', quantity: '', unit_cost: '' },
    ])
  }

  const removeItem = (index: number) => {
    setItems((current) =>
      current.length > 1
        ? current.filter((_, itemIndex) => itemIndex !== index)
        : current
    )
  }

  const generateInvoice = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    setSuccess('')

    if (customerMode === 'lead' && !customLead) {
      setError('Select an existing lead.')
      return
    }

    if (
      customerMode === 'custom' &&
      !customerName.trim() &&
      !companyName.trim()
    ) {
      setError('Enter a customer name or company name.')
      return
    }

    if (dueDate && invoiceDate && dueDate < invoiceDate) {
      setError('Due date cannot be before invoice date.')
      return
    }

    const validItems = items
      .map((item) => ({
        name: item.name.trim(),
        quantity: Number(item.quantity),
        unit_cost: Number(item.unit_cost),
      }))
      .filter(
        (item) =>
          item.name &&
          Number.isFinite(item.quantity) &&
          item.quantity > 0 &&
          Number.isFinite(item.unit_cost) &&
          item.unit_cost >= 0
      )

    if (!validItems.length) {
      setError('Add at least one valid invoice item.')
      return
    }

    if (
      !businessName.trim() &&
      !businessAddress.trim() &&
      !businessPhone.trim() &&
      !businessEmail.trim()
    ) {
      setError(
        'Configure your business details in Settings before generating an invoice.'
      )
      return
    }

    setLoading(true)

    try {
      const response = await apiFetch('/invoices', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          lead_id: null,
          custom_lead_id:
            customerMode === 'lead' ? customLead?.id ?? null : null,
          customer_name: customerName.trim() || null,
          company_name: companyName.trim() || null,
          customer_phone: customerPhone.trim() || null,
          customer_email: customerEmail.trim() || null,
          billing_address: billingAddress.trim() || null,
          number: null,
          currency: currency.toUpperCase(),
          date: invoiceDate,
          due_date: dueDate || null,
          payment_terms: paymentTerms.trim() || null,
          purchase_order: purchaseOrder.trim() || null,
          tax_title:
            Number(taxPercent) > 0
              ? taxTitle.trim() || 'GST'
              : null,
          tax_percent:
            Number(taxPercent) > 0
              ? Number(taxPercent)
              : null,
          items: validItems.map((item) => ({
            name: item.name,
            quantity: item.quantity,
            unit_cost: item.unit_cost,
          })),
          notes: notes.trim() || null,
        }),
      })

      if (!response.ok) {
        const data = await response.json().catch(() => null)

        const detail = data?.detail
        const message = typeof detail === 'string'
          ? detail
          : Array.isArray(detail)
            ? detail.map((item: { msg?: string }) => item?.msg || 'Invalid input').join(', ')
            : detail?.message || 'Failed to generate invoice.'

        throw new Error(message)
      }

      const pdf = await response.blob()
      const contentType = response.headers.get('content-type') || ''
      const assigned = response.headers.get('X-Invoice-Number') || 'invoice'

      if (!contentType.includes('application/pdf')) {
        throw new Error('The server did not return a PDF.')
      }

      const url = window.URL.createObjectURL(pdf)
      const anchor = document.createElement('a')

      anchor.href = url
      anchor.download = `invoice-${assigned.replace(/[^A-Za-z0-9._-]+/g, '-')}.pdf`

      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()

      window.setTimeout(() => {
        window.URL.revokeObjectURL(url)
      }, 1000)

      setSuccess(`Invoice ${assigned} generated successfully.`)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to generate invoice.'
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-screen min-w-0">

      <main className={`${styles.page} min-w-0 flex-1 p-4 sm:p-6 lg:p-9`}>
        <div className="mx-auto max-w-7xl">

          {/* PAGE HEADER */}
          <header className="mb-8">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--accent)]">
              Billing & Finance
            </p>

            <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
                  Create Invoice
                </h1>

                <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--text-muted)]">
                  Prepare a professional invoice for an existing lead
                  or a manually entered customer.
                </p>
              </div>

              <div className="rounded-xl border border-[var(--border-soft)] bg-[var(--bg-surface)] px-4 py-2">
                <p className="text-[10px] uppercase tracking-wider text-[var(--text-soft)]">
                  Invoice date
                </p>
                <p className="mt-1 text-sm font-medium text-[var(--text-primary)]">
                  {invoiceDate || 'Not selected'}
                </p>
              </div>
            </div>
          </header>

                    <div className="mb-6 grid w-full max-w-xs grid-cols-2 gap-2 rounded-xl bg-[var(--bg-surface)] p-1">
            <button
              type="button"
              onClick={() => setTab('create')}
              className={`rounded-lg px-3 py-2 text-xs font-semibold ${tab === 'create' ? 'bg-blue-600 text-white' : 'text-[var(--text-muted)]'}`}
            >
              Create
            </button>
            <button
              type="button"
              onClick={() => setTab('history')}
              className={`rounded-lg px-3 py-2 text-xs font-semibold ${tab === 'history' ? 'bg-blue-600 text-white' : 'text-[var(--text-muted)]'}`}
            >
              History
            </button>
          </div>

          {tab === 'history' && <InvoiceHistory />}

          {/* FEEDBACK */}
          {error && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-3 rounded-xl border border-rose-400/20 bg-rose-500/[0.08] p-4"
            >
              <span className="text-rose-700">!</span>
              <p className="text-sm text-rose-700">{error}</p>
            </div>
          )}

          {success && (
            <div
              role="status"
              className="mb-5 rounded-xl border border-emerald-400/20 bg-emerald-500/[0.08] p-4 text-sm text-emerald-700"
            >
              {success}
            </div>
          )}

          {tab === 'create' && (
            <form
              onSubmit={generateInvoice}
              className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1fr)_340px]"
            >
            {/* MAIN FORM */}
            <div className="min-w-0 space-y-6">

              {/* CUSTOMER */}
              <Section
                title="Customer Information"
                description="Choose an existing CRM lead or enter a new customer."
              >
                <div className="mb-5 grid grid-cols-2 gap-2 rounded-xl bg-[var(--bg-surface)] p-1">
                  <button
                    type="button"
                    onClick={() => setCustomerMode('lead')}
                    className={`rounded-lg px-3 py-2.5 text-xs font-semibold transition ${
                      customerMode === 'lead'
                        ? 'bg-blue-600 text-white shadow'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    Existing Lead
                  </button>

                  <button
                    type="button"
                    onClick={() => setCustomerMode('custom')}
                    className={`rounded-lg px-3 py-2.5 text-xs font-semibold transition ${
                      customerMode === 'custom'
                        ? 'bg-blue-600 text-white shadow'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    Custom Customer
                  </button>
                </div>

                {customerMode === 'lead' && (
                  <div className="mb-5">
                    <Field label="Select CRM Lead">
                      <LeadPicker
                        selected={customLead}
                        onSelect={handleLeadSelect}
                        disabled={loading}
                      />
                    </Field>
                  </div>
                )}

                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Customer Name">
                    <input
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Enter customer name"
                      className={inputClass}
                    />
                  </Field>

                  <Field label="Company Name">
                    <input
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      placeholder="Enter company name"
                      className={inputClass}
                    />
                  </Field>

                  <Field label="Phone Number">
                    <input
                      type="tel"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="Enter phone number"
                      className={inputClass}
                    />
                  </Field>

                  <Field label="Email Address">
                    <input
                      type="email"
                      value={customerEmail}
                      onChange={(e) => setCustomerEmail(e.target.value)}
                      placeholder="customer@example.com"
                      className={inputClass}
                    />
                  </Field>
                </div>

                <div className="mt-4">
                  <Field label="Billing Address">
                    <textarea
                      rows={3}
                      value={billingAddress}
                      onChange={(e) => setBillingAddress(e.target.value)}
                      placeholder="Enter billing address"
                      className={inputClass}
                    />
                  </Field>
                </div>
              </Section>

              {/* BUSINESS */}
              <Section
                title="Your Business"
                description="Business details are loaded from your CRM Settings."
              >
                {businessSettingsLoading ? (
                  <div className="animate-pulse space-y-3">
                    <div className="h-12 rounded-xl bg-[var(--bg-surface)]" />
                    <div className="h-12 rounded-xl bg-[var(--bg-surface)]" />
                  </div>
                ) : (
                  <>
                    <div className="flex flex-col gap-4 sm:flex-row">
                      {logoUrl && (
                        <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-white p-2">
                          <img
                            src={logoUrl}
                            alt="Business logo"
                            className="max-h-full max-w-full object-contain"
                          />
                        </div>
                      )}

                      <div className="min-w-0">
                        <h3 className="break-words text-base font-semibold text-[var(--text-primary)]">
                          {businessName || 'Business name not configured'}
                        </h3>
                        <p className="mt-1 whitespace-pre-line text-xs text-[var(--text-muted)]">
                          {businessAddress || 'Address not configured'}
                        </p>
                      </div>
                    </div>

                    <div className="mt-5 grid gap-3 sm:grid-cols-2">
                      <div className="rounded-xl border border-[var(--border-soft)] bg-[var(--bg-surface)] p-3">
                        <p className="text-[10px] uppercase tracking-wider text-[var(--text-soft)]">
                          Business Phone
                        </p>
                        <p className="mt-1 break-all text-sm text-[var(--text-primary)]">
                          {businessPhone || 'Not configured'}
                        </p>
                      </div>

                      <div className="rounded-xl border border-[var(--border-soft)] bg-[var(--bg-surface)] p-3">
                        <p className="text-[10px] uppercase tracking-wider text-[var(--text-soft)]">
                          Business Email
                        </p>
                        <p className="mt-1 break-all text-sm text-[var(--text-primary)]">
                          {businessEmail || 'Not configured'}
                        </p>
                      </div>
                    </div>

                    <p className="mt-4 text-xs text-[var(--text-muted)]">
                      To update these details, visit Business Settings.
                    </p>
                  </>
                )}
              </Section>

              {/* INVOICE DETAILS */}
              <Section
                title="Invoice Details"
                description="Set the invoice reference, dates and payment information."
              >
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Invoice Number (assigned on save)">
                    <input
                      value={invoiceNumber}
                      onChange={(e) => setInvoiceNumber(e.target.value)}
                      placeholder="Assigned automatically"
                      disabled
                      className={inputClass}
                    />
                  </Field>

                  <Field label="Currency">
                    <select
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value)}
                      className={inputClass}
                    >
                      <option value="INR">INR - Indian Rupee</option>
                      <option value="USD">USD - US Dollar</option>
                      <option value="EUR">EUR - Euro</option>
                      <option value="GBP">GBP - Pound Sterling</option>
                    </select>
                  </Field>

                  <Field label="Invoice Date">
                    <input
                      type="date"
                      value={invoiceDate}
                      onChange={(e) => setInvoiceDate(e.target.value)}
                      className={inputClass}
                    />
                  </Field>

                  <Field label="Due Date">
                    <input
                      type="date"
                      min={invoiceDate}
                      value={dueDate}
                      onChange={(e) => setDueDate(e.target.value)}
                      className={inputClass}
                    />
                  </Field>

                  <Field label="Payment Terms">
                    <input
                      value={paymentTerms}
                      onChange={(e) => setPaymentTerms(e.target.value)}
                      placeholder="e.g. Net 15 days"
                      className={inputClass}
                    />
                  </Field>

                  <Field label="Purchase Order / Reference">
                    <input
                      value={purchaseOrder}
                      onChange={(e) => setPurchaseOrder(e.target.value)}
                      placeholder="Optional reference"
                      className={inputClass}
                    />
                  </Field>
                </div>
              </Section>

              {/* LINE ITEMS */}
              <Section
                title="Invoice Items"
                description="Add the products or services being invoiced."
              >
                <div className="space-y-3">
                  {items.map((item, index) => {
                    const lineTotal =
                      Math.max(0, Number(item.quantity) || 0) *
                      Math.max(0, Number(item.unit_cost) || 0)

                    return (
                      <div
                        key={index}
                        className="rounded-xl border border-[var(--border-soft)] bg-[var(--bg-surface)] p-4"
                      >
                        <div className="mb-3 flex items-center justify-between">
                          <span className="text-xs font-semibold text-[var(--text-muted)]">
                            ITEM {String(index + 1).padStart(2, '0')}
                          </span>

                          <button
                            type="button"
                            disabled={items.length === 1 || loading}
                            onClick={() => removeItem(index)}
                            className="text-xs font-medium text-rose-700 transition hover:text-rose-700 disabled:opacity-25"
                          >
                            Remove
                          </button>
                        </div>

                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_100px_140px]">
                          <Field label="Product / Service">
                            <input
                              required
                              value={item.name}
                              onChange={(e) =>
                                updateItem(index, 'name', e.target.value)
                              }
                              placeholder="Item description"
                              className={inputClass}
                            />
                          </Field>

                          <Field label="Quantity">
                            <input
                              required
                              type="number"
                              min="0.01"
                              step="any"
                              value={item.quantity}
                              onChange={(e) =>
                                updateItem(index, 'quantity', e.target.value)
                              }
                              placeholder="1"
                              className={inputClass}
                            />
                          </Field>

                          <Field label="Unit Price">
                            <input
                              required
                              type="number"
                              min="0"
                              step="any"
                              value={item.unit_cost}
                              onChange={(e) =>
                                updateItem(index, 'unit_cost', e.target.value)
                              }
                              placeholder="0.00"
                              className={inputClass}
                            />
                          </Field>
                        </div>

                        <div className="mt-3 flex justify-end border-t border-[var(--border-soft)] pt-3">
                          <p className="text-xs text-[var(--text-muted)]">
                            Line total:{' '}
                            <span className="ml-2 font-semibold text-[var(--text-primary)]">
                              {money(lineTotal, currency)}
                            </span>
                          </p>
                        </div>
                      </div>
                    )
                  })}
                </div>

                <button
                  type="button"
                  disabled={loading}
                  onClick={addItem}
                  className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-blue-400/30 px-4 py-3 text-xs font-semibold text-[var(--accent)] transition hover:border-blue-400/60 hover:bg-blue-500/[0.05] disabled:opacity-40"
                >
                  <span className="text-lg">+</span>
                  Add Another Item
                </button>
              </Section>

              {/* TAX */}
              <Section
                title="Tax & Additional Information"
                description="Configure applicable tax and invoice notes."
              >
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Tax Name">
                    <input
                      value={taxTitle}
                      onChange={(e) => setTaxTitle(e.target.value)}
                      placeholder="GST"
                      className={inputClass}
                    />
                  </Field>

                  <Field label="Tax Percentage">
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="any"
                      value={taxPercent}
                      onChange={(e) => {
                        const value = e.target.value

                        if (value === '') {
                          setTaxPercent('')
                          return
                        }

                        const numericValue = Number(value)

                        if (!Number.isFinite(numericValue)) return

                        setTaxPercent(
                          String(
                            Math.min(100, Math.max(0, numericValue))
                          )
                        )
                      }}
                      placeholder="0"
                      className={inputClass}
                    />
                  </Field>
                </div>

                <div className="mt-4">
                  <Field label="Invoice Notes">
                    <textarea
                      rows={4}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Add additional information for your customer..."
                      className={inputClass}
                    />
                  </Field>
                </div>
              </Section>
            </div>

            {/* INVOICE SUMMARY */}
            <aside className="min-w-0 xl:sticky xl:top-6 xl:h-fit">
              <section className="overflow-hidden rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-card)] shadow-xl shadow-black/10">
                <div className="border-b border-[var(--border-soft)] bg-[var(--bg-surface)] p-5">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
                      Invoice Summary
                    </p>

                    <span className="rounded-full border border-blue-400/20 bg-blue-500/10 px-2.5 py-1 text-[10px] text-[var(--accent)]">
                      Draft
                    </span>
                  </div>

                  <h3 className="mt-4 break-all text-xl font-bold text-[var(--text-primary)]">
                    {invoiceNumber || 'New Invoice'}
                  </h3>

                  <p className="mt-1 text-xs text-[var(--text-muted)]">
                    {invoiceDate || 'Invoice date not selected'}
                  </p>
                </div>

                <div className="space-y-5 p-5">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-soft)]">
                      Bill To
                    </p>

                    <p className="mt-2 break-words text-sm font-semibold text-[var(--text-primary)]">
                      {customerName ||
                        companyName ||
                        'Customer not selected'}
                    </p>

                    {companyName && customerName && (
                      <p className="mt-1 text-xs text-[var(--text-muted)]">
                        {companyName}
                      </p>
                    )}

                    {customerPhone && (
                      <p className="mt-2 text-xs text-[var(--text-muted)]">
                        {customerPhone}
                      </p>
                    )}

                    {customerEmail && (
                      <p className="mt-1 break-all text-xs text-[var(--text-muted)]">
                        {customerEmail}
                      </p>
                    )}

                    {billingAddress && (
                      <p className="mt-2 whitespace-pre-line text-xs leading-5 text-[var(--text-muted)]">
                        {billingAddress}
                      </p>
                    )}
                  </div>

                  <div className="border-t border-[var(--border-soft)] pt-4">
                    <div className="mb-3 flex justify-between text-xs text-[var(--text-muted)]">
                      <span>Items</span>
                      <span>{items.length}</span>
                    </div>

                    <div className="space-y-3 text-sm">
                      <div className="flex justify-between gap-3">
                        <span className="text-[var(--text-muted)]">Subtotal</span>
                        <span className="font-medium text-[var(--text-primary)]">
                          {money(subtotal, currency)}
                        </span>
                      </div>

                      <div className="flex justify-between gap-3">
                        <span className="text-[var(--text-muted)]">
                          {taxTitle || 'Tax'} ({safeTaxPercent}%)
                        </span>
                        <span className="font-medium text-[var(--text-primary)]">
                          {money(taxAmount, currency)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl border border-[var(--border-soft)] bg-[var(--accent-soft)] p-4">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Grand Total
                    </p>

                    <p className="mt-2 break-all text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                      {money(total, currency)}
                    </p>
                  </div>

                  <div className="space-y-2 text-xs text-[var(--text-muted)]">
                    <div className="flex justify-between gap-2">
                      <span>Due date</span>
                      <span className="text-[var(--text-muted)]">
                        {dueDate || 'Not specified'}
                      </span>
                    </div>

                    <div className="flex justify-between gap-2">
                      <span>Payment terms</span>
                      <span className="text-right text-[var(--text-muted)]">
                        {paymentTerms || 'Not specified'}
                      </span>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading || businessSettingsLoading}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3.5 text-sm font-semibold text-white shadow-lg shadow-blue-950/30 transition hover:bg-blue-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {loading ? (
                      <>
                        <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                        Generating PDF...
                      </>
                    ) : (
                      'Generate Invoice PDF'
                    )}
                  </button>

                  <p className="text-center text-[10px] leading-5 text-[var(--text-soft)]">
                    Invoice generation is processed securely through your backend.
                  </p>
                </div>
              </section>
            </aside>
            
          </form>
          )}
          
        </div>
      </main>
    </div>
  )
}