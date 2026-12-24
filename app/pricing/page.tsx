"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

type BillingPeriod = "monthly" | "annual";
type Currency = "INR" | "USD";

const INR_PER_USD = 83; // Display conversion reference; update to the rate used by billing.
const PRICING = {
  starter: { monthly: 500, annual: 5500 },
  pro: { monthly: 799, annual: 8000 },
  enterpriseFrom: 799,
} as const;

const plans = [
  {
    key: "free",
    tier: "Free",
    name: "Free",
    description: "Try Tynato with the basics and see how it fits your workflow.",
    features: ["Lead connections", "1 AI analysis", "2 invoices per month"],
    featured: false,
  },
  {
    key: "starter",
    tier: "Silver",
    name: "Starter",
    description: "For small teams getting organised with leads, follow-ups and invoicing.",
    features: ["Up to 2 users", "4 AI searches per month", "Lead management", "Invoice generation", "12 invoices per month"],
    featured: false,
  },
  {
    key: "pro",
    tier: "Gold",
    name: "Pro",
    description: "For growing teams that need more users, deeper call insights and unlimited invoices.",
    features: ["Up to 4 users", "10 to 15 AI analyses per month", "Unlimited invoices", "Lead management", "Follow-ups and reminders"],
    featured: true,
  },
  {
    key: "enterprise",
    tier: "Platinum",
    name: "Enterprise",
    description: "Tailored for larger organisations with custom needs and unlimited users.",
    features: ["Unlimited users", "Customisable features", "Custom AI analysis volume", "Unlimited invoices", "Tailored onboarding"],
    featured: false,
  },
] as const;

const comparison = [
  ["Users", "—", "2", "Up to 4", "Unlimited"],
  ["Lead connections", "✓", "✓", "✓", "✓"],
  ["Lead management", "—", "✓", "✓", "✓"],
  ["AI analysis / searches per month", "1", "4 searches", "10 to 15 analyses", "Custom"],
  ["Invoices per month", "2", "12", "Unlimited", "Unlimited"],
  ["Invoice generation", "—", "✓", "✓", "✓"],
  ["Custom features", "—", "—", "—", "✓"],
];

const faqs = [
  ["How does the free plan work?", "The free plan includes lead connections, one AI analysis and two invoices per month. It is a good way to see how Tynato fits your workflow before you upgrade."],
  ["Can I start a trial before choosing a plan?", "Yes. Click Start a trial on any plan to begin. You can compare plans at any point and move to the one that fits your team."],
  ["What counts as an AI analysis or AI search?", "Each AI analysis or search is one use of Tynato's AI features, such as reviewing a call or searching leads with AI. Your plan sets how many you get each month."],
  ["Can I pay in US dollars or Indian rupees?", "Yes. Use the currency switcher at the top of this page to view prices in USD or INR."],
  ["When is Enterprise right for us?", "Choose Enterprise if you need more than four users, custom features, or higher AI analysis volumes. Our sales team will design a plan around your needs."],
] as const;

function formatPrice(amountInr: number, currency: Currency) {
  const amount = currency === "INR" ? amountInr : amountInr / INR_PER_USD;
  return new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: currency === "INR" ? 0 : 2,
  }).format(amount);
}

export default function PricingModulePage() {
  const [billing, setBilling] = useState<BillingPeriod>("monthly");
  const [currency, setCurrency] = useState<Currency>("INR");
  const prices = useMemo(() => {
    const period = billing;
    return {
      starter: PRICING.starter[period],
      pro: PRICING.pro[period],
      enterpriseFrom: PRICING.enterpriseFrom,
      starterSaving: PRICING.starter.monthly * 12 - PRICING.starter.annual,
      proSaving: PRICING.pro.monthly * 12 - PRICING.pro.annual,
    };
  }, [billing]);

  const priceFor = (key: string) => {
    if (key === "starter") return prices.starter;
    if (key === "pro") return prices.pro;
    return 0;
  };

  return (
    <main className="crm-page min-h-screen px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <div className="mb-5 flex justify-start">
          <Link
            href="/"
            aria-label="Back to Tynato CRM home page"
            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[var(--border-soft)] bg-[var(--bg-card)] px-4 py-2 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M19 12H5" />
              <path d="m12 19-7-7 7-7" />
            </svg>
            Back to Home
          </Link>
        </div>

        <section className="pb-8 pt-4 text-center sm:pt-8">
          <span className="inline-flex rounded-full bg-[var(--accent-soft)] px-4 py-1.5 text-sm font-semibold text-[var(--accent)]">Pricing</span>
          <h1 className="mx-auto mt-5 max-w-3xl text-3xl font-bold tracking-tight text-[var(--text-primary)] sm:text-5xl">Simple plans that grow with your sales team.</h1>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-7 text-[var(--text-muted)]">Start free, then move up when your team needs more users, more AI analysis and more invoices. No surprises.</p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-4">
            <div className="crm-surface inline-flex rounded-full p-1" aria-label="Billing period">
              <button onClick={() => setBilling("monthly")} className={`rounded-full px-4 py-2 text-sm font-semibold ${billing === "monthly" ? "bg-[var(--text-primary)] text-[var(--bg-card)]" : "text-[var(--text-muted)]"}`}>Monthly</button>
              <button onClick={() => setBilling("annual")} className={`rounded-full px-4 py-2 text-sm font-semibold ${billing === "annual" ? "bg-[var(--text-primary)] text-[var(--bg-card)]" : "text-[var(--text-muted)]"}`}>Annual <span className="ml-1 text-xs">Save more</span></button>
            </div>
            <div className="crm-surface inline-flex rounded-full p-1" aria-label="Currency">
              <button onClick={() => setCurrency("INR")} className={`rounded-full px-4 py-2 text-sm font-semibold ${currency === "INR" ? "bg-[var(--text-primary)] text-[var(--bg-card)]" : "text-[var(--text-muted)]"}`}>INR ₹</button>
              <button onClick={() => setCurrency("USD")} className={`rounded-full px-4 py-2 text-sm font-semibold ${currency === "USD" ? "bg-[var(--text-primary)] text-[var(--bg-card)]" : "text-[var(--text-muted)]"}`}>USD $</button>
            </div>
          </div>
        </section>

        <section className="grid gap-4 py-6 md:grid-cols-2 xl:grid-cols-4">
          {plans.map((plan) => {
            const amount = priceFor(plan.key);
            const isFree = plan.key === "free";
            const isEnterprise = plan.key === "enterprise";
            return (
              <article key={plan.key} className={`crm-card relative flex flex-col p-6 ${plan.featured ? "border-2 border-[var(--accent)] shadow-lg" : ""}`}>
                {plan.featured && <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-[var(--accent)] px-3 py-1 text-xs font-semibold text-white">Most popular</span>}
                <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-soft)]">{plan.tier}</p>
                <h2 className="mt-2 text-xl font-bold text-[var(--text-primary)]">{plan.name}</h2>
                <p className="mt-2 min-h-[58px] text-sm leading-6 text-[var(--text-muted)]">{plan.description}</p>
                <div className="mt-4 text-3xl font-bold tracking-tight text-[var(--text-primary)]">
                  {isFree ? "Free" : isEnterprise ? "Custom" : formatPrice(amount, currency)}
                  {!isFree && <span className="ml-1 text-sm font-medium text-[var(--text-muted)]">/ {billing === "annual" ? "year" : "month"}</span>}
                </div>
                <p className="mt-2 min-h-10 text-xs text-[var(--text-soft)]">
                  {isFree ? "No credit card needed" : isEnterprise ? `From ${formatPrice(PRICING.enterpriseFrom, currency)} / month; custom pricing based on your needs` : billing === "annual" ? `Annual subscription · Save ${formatPrice(plan.key === "starter" ? prices.starterSaving : prices.proSaving, currency)} per year` : "Billed monthly"}
                </p>
                <a href={isEnterprise ? "#contact-sales" : "/login"} className={`mt-4 inline-flex min-h-11 items-center justify-center rounded-lg px-4 text-sm font-semibold transition ${plan.featured ? "bg-[var(--accent)] text-white hover:opacity-90" : "border border-[var(--border-soft)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:border-[var(--accent)]"}`}>{isEnterprise ? "Contact sales" : "Start a trial"}</a>
                <ul className="mt-5 space-y-3 border-t border-[var(--border-soft)] pt-5">
                  {plan.features.map((feature) => <li key={feature} className="flex gap-2 text-sm text-[var(--text-muted)]"><span className="mt-0.5 text-[var(--accent)]">✓</span>{feature}</li>)}
                </ul>
              </article>
            );
          })}
        </section>
        <p className="text-center text-sm text-[var(--text-soft)]">Prices shown in {currency === "INR" ? "Indian rupees" : "US dollars"}. Annual plans are billed once per year. USD amounts are approximate conversions using ₹{INR_PER_USD} per USD.</p>

        <section id="contact-sales" className="crm-card mt-10 grid gap-8 bg-[#17243B] p-6 text-white sm:p-10 lg:grid-cols-[1.4fr_1fr] lg:items-center">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-300">Enterprise · Platinum</p>
            <h2 className="mt-2 text-2xl font-bold sm:text-3xl">Need more than 4 users or a custom setup?</h2>
            <p className="mt-3 leading-7 text-slate-300">Enterprise starts from {formatPrice(PRICING.enterpriseFrom, currency)} per month and is priced around your team size and the features you need. Talk to our sales team and we will put together a plan.</p>
            <ul className="mt-4 space-y-2 text-sm text-slate-200">{["Unlimited users across teams and regions", "Custom features and integrations", "Volume-based AI analysis", "Dedicated onboarding and support"].map((x) => <li key={x}>— {x}</li>)}</ul>
          </div>
          <div className="rounded-xl border border-white/15 bg-white/5 p-6">
            <h3 className="text-lg font-bold">Talk to sales</h3>
            <p className="mt-2 text-sm leading-6 text-slate-300">Tell us your team size and requirements. We reply within one business day.</p>
            <a className="mt-4 inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-white px-4 text-sm font-semibold text-[#17243B] hover:bg-slate-100" href="mailto:sales@tynato.com?subject=Tynato%20CRM%20Enterprise%20enquiry">Contact sales</a>
          </div>
        </section>

        <section className="py-14">
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--accent)]">Compare plans</p>
          <h2 className="mt-2 text-3xl font-bold text-[var(--text-primary)]">Everything side by side</h2>
          <p className="mt-3 text-[var(--text-muted)]">Check exactly what each plan includes before you start your trial.</p>
          <div className="crm-card mt-7 overflow-x-auto">
            <table className="min-w-[720px] text-sm">
              <thead className="bg-[var(--bg-surface)]"><tr>{["Feature", "Free", "Starter", "Pro", "Enterprise"].map((h) => <th key={h} className="px-4 py-4 text-left font-bold">{h}</th>)}</tr></thead>
              <tbody>{comparison.map((row) => <tr key={row[0]} className="border-t border-[var(--border-soft)]">{row.map((cell, i) => <td key={`${row[0]}-${i}`} className={`px-4 py-4 ${i === 0 ? "font-medium text-[var(--text-muted)]" : "text-center"} ${cell === "✓" ? "font-bold text-emerald-600" : ""}`}>{cell}</td>)}</tr>)}</tbody>
            </table>
          </div>
        </section>

        <section className="py-8">
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--accent)]">FAQ</p>
          <h2 className="mt-2 text-3xl font-bold text-[var(--text-primary)]">Questions about pricing</h2>
          <div className="mt-6 grid max-w-4xl gap-3">
            {faqs.map(([question, answer], i) => <details key={question} open={i === 0} className="crm-card p-5"><summary className="cursor-pointer font-semibold text-[var(--text-primary)]">{question}</summary><p className="mt-3 text-sm leading-6 text-[var(--text-muted)]">{answer}</p></details>)}
          </div>
        </section>

        <section className="py-14 text-center">
          <h2 className="text-3xl font-bold text-[var(--text-primary)] sm:text-4xl">Ready to keep every conversation moving?</h2>
          <p className="mx-auto mt-4 max-w-xl text-base leading-7 text-[var(--text-muted)]">Start a trial today, or talk to sales about an Enterprise plan for your team.</p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <a href="/login" className="inline-flex min-h-11 items-center justify-center rounded-lg bg-[var(--accent)] px-5 text-sm font-semibold text-white hover:opacity-90">Start a trial</a>
            <a href="#contact-sales" className="inline-flex min-h-11 items-center justify-center rounded-lg border border-[var(--border-soft)] bg-[var(--bg-card)] px-5 text-sm font-semibold text-[var(--text-primary)] hover:border-[var(--accent)]">Contact sales</a>
          </div>
        </section>
      </div>
    </main>
  );
}
