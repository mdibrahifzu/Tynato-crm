import Link from 'next/link'

type IconName = 'arrow' | 'check' | 'leads' | 'calendar' | 'conversation' | 'chart' | 'users' | 'search' | 'spark' | 'clock' | 'target' | 'phone'

function Icon({ name, className = 'h-5 w-5' }: { name: IconName; className?: string }) {
  const common = {
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.7,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    className,
    'aria-hidden': true as const,
  }

  switch (name) {
    case 'arrow': return <svg {...common}><path d="M5 19 19 5M8 5h11v11" /></svg>
    case 'check': return <svg {...common}><path d="m5 12 4 4L19 6" /></svg>
    case 'leads': return <svg {...common}><circle cx="9" cy="8" r="3.2" /><path d="M3.5 19c.4-3.2 2.3-4.8 5.5-4.8s5.1 1.6 5.5 4.8M17 8h4m-2-2v4m-2.5 5H21m-4.5 3H21" /></svg>
    case 'calendar': return <svg {...common}><rect x="3.5" y="5" width="17" height="15.5" rx="2" /><path d="M7.5 3v4M16.5 3v4M3.5 9.5h17M8 13h3m-3 3.5h6" /></svg>
    case 'conversation': return <svg {...common}><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H11l-5.5 4v-4A2.5 2.5 0 0 1 4 13.5z" /><path d="M8 8h8M8 11.5h5" /></svg>
    case 'chart': return <svg {...common}><path d="M4 19.5V12m5 7.5V5m5 14.5v-9m5 9V8" /><path d="M2.5 20.5h19" /></svg>
    case 'users': return <svg {...common}><circle cx="9" cy="8" r="3" /><path d="M3.5 19c.4-3.1 2.2-4.7 5.5-4.7s5.1 1.6 5.5 4.7M16 5.5a3 3 0 0 1 0 5.8m1.5 3c1.8.6 2.8 2.1 3 4.7" /></svg>
    case 'search': return <svg {...common}><circle cx="10.8" cy="10.8" r="6.3" /><path d="m15.5 15.5 4.2 4.2" /></svg>
    case 'spark': return <svg {...common}><path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" /><path d="m19 16 .8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16Z" /></svg>
    case 'clock': return <svg {...common}><circle cx="12" cy="12" r="8.5" /><path d="M12 7v5l3.2 2" /></svg>
    case 'target': return <svg {...common}><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.5" /><circle cx="12" cy="12" r="1" /></svg>
    case 'phone': return <svg {...common}><path d="M7 3.8 9.5 3l2 4.8-2.1 1.5a14.5 14.5 0 0 0 5.3 5.3l1.5-2.1 4.8 2-.8 2.5a2.2 2.2 0 0 1-2.4 1.5A16.5 16.5 0 0 1 4.5 6.2 2.2 2.2 0 0 1 7 3.8Z" /></svg>
    default: return null
  }
}

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/" className="group inline-flex items-center gap-3" aria-label="Tynato CRM home">
      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#1D3D6B] text-base font-bold tracking-tight text-white shadow-[0_7px_18px_rgba(29,61,107,0.24)] transition group-hover:-translate-y-0.5">T</span>
      <span className="block">
        <span className="block text-[17px] font-bold leading-5 tracking-[-0.04em] text-[#17243B]">Tynato</span>
        {!compact && <span className="mt-1 block text-[9px] font-semibold uppercase tracking-[0.16em] text-[#697991]">Customer workspace</span>}
      </span>
    </Link>
  )
}

function WorkspacePreview() {
  const leads = [
    { initials: 'AK', name: 'Aarav Kumar', company: 'Saffron Homes', status: 'New', tone: 'bg-[#E8EFFB] text-[#315A96]', action: 'Review enquiry' },
    { initials: 'SM', name: 'Sahana Menon', company: 'Aria Interiors', status: 'Follow-up', tone: 'bg-[#F7EDDE] text-[#8B5B20]', action: 'Call today' },
    { initials: 'RJ', name: 'Rahul Jain', company: 'Vertex Realty', status: 'Interested', tone: 'bg-[#E6F0E9] text-[#35664A]', action: 'Share proposal' },
  ]

  return (
    <div className="relative mx-auto w-full max-w-[690px]">
      <div className="absolute -inset-6 -z-10 rounded-[34px] bg-[radial-gradient(ellipse_at_center,rgba(42,78,130,0.16),transparent_68%)] blur-2xl" />
      <div className="overflow-hidden rounded-[22px] border border-[#CCD6E4] bg-[#F9FBFD] shadow-[0_32px_90px_rgba(23,39,65,0.20)] ring-1 ring-white/80">
        <div className="flex h-12 items-center justify-between border-b border-[#DCE3ED] bg-[#E9EEF5] px-4 sm:px-5">
          <div className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-[#C78C8B]" /><span className="h-2.5 w-2.5 rounded-full bg-[#C5A66D]" /><span className="h-2.5 w-2.5 rounded-full bg-[#83A88F]" /></div>
          <span className="rounded-md border border-[#D5DDE8] bg-[#F8FAFC] px-3 py-1 text-[9px] font-medium text-[#66758B]">app.tynato.com / workspace</span>
          <span className="h-6 w-6 rounded-full bg-[#D5DFEE]" />
        </div>

        <div className="grid min-h-[415px] grid-cols-1 sm:grid-cols-[142px_1fr]">
          <aside className="hidden border-r border-[#DCE3ED] bg-[#F0F3F8] px-3 py-5 sm:block">
            <div className="mb-8 flex items-center gap-2 px-1.5"><span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#1D3D6B] text-[10px] font-bold text-white">T</span><span className="text-xs font-bold tracking-tight text-[#23334D]">Tynato</span></div>
            <p className="mb-2 px-2 text-[8px] font-bold uppercase tracking-[0.16em] text-[#8996A9]">Workspace</p>
            <nav aria-label="Product preview navigation" className="space-y-1 text-[10px] font-medium">
              <div className="rounded-lg bg-[#DCE6F4] px-2.5 py-2.5 font-semibold text-[#244B80]">Overview</div>
              <div className="rounded-lg px-2.5 py-2.5 text-[#66758B]">Leads</div>
              <div className="rounded-lg px-2.5 py-2.5 text-[#66758B]">Follow-ups</div>
              <div className="rounded-lg px-2.5 py-2.5 text-[#66758B]">Call insights</div>
            </nav>
            <div className="mt-8 border-t border-[#DCE3ED] pt-4"><p className="px-2 text-[8px] font-bold uppercase tracking-[0.16em] text-[#8996A9]">Manage</p><div className="mt-2 rounded-lg px-2.5 py-2.5 text-[10px] font-medium text-[#66758B]">Team settings</div></div>
          </aside>

          <div className="min-w-0 bg-[#FBFCFE] p-4 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><p className="text-[9px] font-bold uppercase tracking-[0.14em] text-[#78879C]">Tuesday · Workspace overview</p><h2 className="mt-1 text-lg font-bold tracking-[-0.04em] text-[#17243B] sm:text-xl">Good morning</h2><p className="mt-1 text-[10px] text-[#68778D]">Here&apos;s what needs your attention.</p></div>
              <span className="rounded-lg border border-[#D7DFEA] bg-white px-3 py-1.5 text-[9px] font-semibold text-[#53647D]">Today</span>
            </div>

            <div className="mt-5 grid grid-cols-3 gap-2 sm:gap-3">
              {[
                { label: 'Open leads', value: '128', note: '+12 this week', icon: 'leads' as const },
                { label: 'Follow-ups', value: '08', note: 'Due today', icon: 'calendar' as const },
                { label: 'Calls reviewed', value: '24', note: 'This month', icon: 'conversation' as const },
              ].map((metric) => (
                <div key={metric.label} className="rounded-xl border border-[#DCE3ED] bg-[#F4F7FB] p-2.5 sm:p-3.5">
                  <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#DCE6F4] text-[#244B80]"><Icon name={metric.icon} className="h-3.5 w-3.5" /></span>
                  <p className="mt-2 text-[8px] font-semibold text-[#718098] sm:text-[9px]">{metric.label}</p><p className="mt-0.5 text-lg font-bold leading-5 tracking-tight text-[#17243B] sm:text-xl">{metric.value}</p><p className="mt-1 hidden text-[8px] text-[#77869B] sm:block">{metric.note}</p>
                </div>
              ))}
            </div>

            <div className="mt-5 flex items-end justify-between gap-3"><div><h3 className="text-[11px] font-bold text-[#263650] sm:text-xs">Recent lead activity</h3><p className="mt-1 text-[9px] text-[#78879A]">A clear view of the next action.</p></div><span className="text-[9px] font-bold text-[#315F9D]">View all</span></div>
            <div className="mt-3 overflow-hidden rounded-xl border border-[#DCE3ED] bg-white">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] bg-[#EAF0F7] px-3 py-2 text-[8px] font-bold uppercase tracking-[0.12em] text-[#77869A] sm:grid-cols-[minmax(0,1fr)_85px_105px]"><span>Customer</span><span className="hidden sm:block">Status</span><span className="text-right">Next action</span></div>
              {leads.map((lead) => (
                <div key={lead.initials} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-t border-[#E7ECF2] px-3 py-2.5 sm:grid-cols-[minmax(0,1fr)_85px_105px]">
                  <div className="flex min-w-0 items-center gap-2"><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#E9EEF5] text-[8px] font-bold text-[#455A78]">{lead.initials}</span><span className="min-w-0"><span className="block truncate text-[9px] font-bold text-[#34445D] sm:text-[10px]">{lead.name}</span><span className="mt-0.5 block truncate text-[8px] text-[#8390A2]">{lead.company}</span></span></div>
                  <span className={`hidden w-fit rounded-full px-2 py-1 text-[8px] font-bold sm:inline-flex ${lead.tone}`}>{lead.status}</span><span className="text-right text-[8px] font-bold text-[#315F9D] sm:text-[9px]">{lead.action}</span>
                </div>
              ))}
            </div>
            <div className="mt-3 flex items-center gap-2 rounded-xl border border-[#D8E1EE] bg-[#EAF0F7] px-3 py-2.5"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-white text-[#244B80]"><Icon name="spark" className="h-3.5 w-3.5" /></span><p className="text-[8px] leading-4 text-[#536780] sm:text-[9px]">Call insights keep important conversation details close to every customer record.</p></div>
            <p className="mt-2 text-right text-[7px] text-[#8D99AA]">Illustrative workspace preview</p>
          </div>
        </div>
      </div>
    </div>
  )
}

const capabilities: { number: string; icon: IconName; title: string; description: string }[] = [
  { number: '01', icon: 'leads', title: 'Lead management', description: 'Keep customer details, ownership, status and notes together in one organised view.' },
  { number: '02', icon: 'calendar', title: 'Follow-through, made clear', description: 'Plan the next conversation, assign responsibility and keep reminders connected to each lead.' },
  { number: '03', icon: 'conversation', title: 'Call intelligence', description: 'Bring recordings and useful conversation insights into the customer workflow.' },
  { number: '04', icon: 'users', title: 'Team visibility', description: 'Give your team a shared view of customer ownership, progress and what needs attention.' },
]

const workflow = [
  { step: '01', title: 'Capture', body: 'Bring every new enquiry into one organised workspace.' },
  { step: '02', title: 'Coordinate', body: 'Keep ownership, context and follow-ups connected.' },
  { step: '03', title: 'Move forward', body: 'Make the next customer action easier to see.' },
]


const homepagePricingPlans = [
  {
    name: 'Free',
    description: 'Explore the essentials',
    price: '₹0',
    period: '/ month',
    features: ['Lead connections', '1 AI analysis', '2 invoices per month'],
    featured: false,
  },
  {
    name: 'Starter',
    description: 'For small teams getting organised',
    price: '₹500',
    period: '/ month',
    features: ['Up to 2 users', '4 AI searches per month', 'Lead management', '12 invoices per month'],
    featured: false,
  },
  {
    name: 'Pro',
    description: 'For growing sales teams',
    price: '₹799',
    period: '/ month',
    features: ['Up to 4 users', '10–15 AI analyses per month', 'Unlimited invoices', 'Follow-ups and reminders'],
    featured: true,
  },
  {
    name: 'Enterprise',
    description: 'A tailored setup for larger teams',
    price: 'Custom',
    period: '',
    features: ['Unlimited users', 'Custom features and AI volume', 'Unlimited invoices', 'Tailored onboarding'],
    featured: false,
  },
]

function HomepagePricingSection() {
  return (
    <section id="pricing" className="border-y border-[#D2DBE7] bg-[#E9EEF5]">
      <div className="mx-auto max-w-[1260px] px-5 py-20 sm:px-8 sm:py-24">
        <div className="mx-auto max-w-[720px] text-center">
          <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-[#42638F]">
            Plans for every stage
          </p>
          <h2 className="mt-4 text-[31px] font-bold leading-[1.15] tracking-[-0.05em] text-[#17243B] sm:text-[40px]">
            Simple pricing that grows with your team.
          </h2>
          <p className="mt-4 text-[12px] leading-6 text-[#5C6D84]">
            Start with the essentials, then upgrade when you need more users,
            AI analysis and invoicing capacity.
          </p>
        </div>

        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {homepagePricingPlans.map((plan) => (
            <article
              key={plan.name}
              className={`group flex flex-col rounded-2xl border p-6 transition duration-200 hover:-translate-y-1 hover:shadow-[0_18px_38px_rgba(31,55,91,0.11)] ${
                plan.featured
                  ? 'border-[#1D3D6B] bg-[#1D3D6B] text-white shadow-[0_15px_35px_rgba(29,61,107,0.18)]'
                  : 'border-[#D5DEE9] bg-[#FBFCFE] text-[#17243B] hover:border-[#AFC1D8]'
              }`}
            >
              {plan.featured && (
                <span className="mb-4 w-fit rounded-full bg-white/15 px-3 py-1 text-[9px] font-bold uppercase tracking-wider text-white">
                  Most popular
                </span>
              )}

              <h3 className="text-[16px] font-bold">{plan.name}</h3>
              <p className={`mt-2 min-h-10 text-[10px] ${
                plan.featured ? 'text-[#C5D4E8]' : 'text-[#64758B]'
              }`}>
                {plan.description}
              </p>

              <div className="mt-5 flex items-baseline gap-1">
                <span className="text-[28px] font-bold tracking-tight">{plan.price}</span>
                <span className={`text-[10px] ${
                  plan.featured ? 'text-[#C5D4E8]' : 'text-[#64758B]'
                }`}>
                  {plan.period}
                </span>
              </div>

              <ul className="mt-6 space-y-3">
                {plan.features.map((feature) => (
                  <li
                    key={feature}
                    className={`flex items-start gap-2 text-[10px] leading-5 ${
                      plan.featured ? 'text-[#E0E9F5]' : 'text-[#53647B]'
                    }`}
                  >
                    <span className="mt-0.5 font-bold">✓</span>
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>

              <Link
                href="/pricing"
                className={`mt-8 inline-flex min-h-10 items-center justify-center rounded-lg px-4 text-[10px] font-bold transition ${
                  plan.featured
                    ? 'bg-white text-[#1D3D6B] group-hover:bg-[#E8EEF5]'
                    : 'bg-[#1D3D6B] text-white group-hover:bg-[#173356]'
                }`}
              >
                View plan details →
              </Link>
            </article>
          ))}
        </div>

        <div className="mt-10 flex flex-col items-center justify-center gap-3 text-center">
          <p className="text-[10px] text-[#6E7D92]">
            Need annual billing, USD pricing or a full feature comparison?
          </p>
          <Link
            href="/modules/pricing"
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-[#1D3D6B] px-6 text-[11px] font-bold text-white shadow-[0_9px_22px_rgba(29,61,107,0.18)] transition hover:-translate-y-0.5 hover:bg-[#173356] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D3D6B]"
          >
            View All Plans
            <Icon name="arrow" className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </section>
  )
}

export default function HomePage() {
  return (
    <main className="min-h-screen overflow-hidden bg-[#E9EEF5] text-[#17243B]">
      <header className="sticky top-0 z-30 border-b border-[#D1DAE7] bg-[#F3F6FA]/95 backdrop-blur-xl">
        <div className="mx-auto flex h-[72px] max-w-[1260px] items-center justify-between px-5 sm:px-8">
          <Brand />
          <nav className="hidden items-center gap-8 text-[12px] font-bold text-[#586A83] md:flex" aria-label="Main navigation">
            <a href="#workspace" className="transition-colors hover:text-[#1D3D6B]">Workspace</a>
            <a href="#capabilities" className="transition-colors hover:text-[#1D3D6B]">Capabilities</a>
            <a href="#approach" className="transition-colors hover:text-[#1D3D6B]">How it works</a>
            <Link href="/pricing" className="transition-colors hover:text-[#1D3D6B]">Pricing</Link>
          </nav>
          <div className="flex items-center gap-3">
            <Link href="/login" className="hidden rounded-lg px-3 py-2 text-[12px] font-bold text-[#53647D] transition hover:bg-[#E4EAF2] hover:text-[#1D3D6B] sm:inline-flex">Sign in</Link>
            <Link href="/login" className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#1D3D6B] px-4 text-[11px] font-bold text-white shadow-[0_7px_17px_rgba(29,61,107,0.22)] transition hover:-translate-y-0.5 hover:bg-[#173356] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D3D6B]">Open workspace <Icon name="arrow" className="h-3.5 w-3.5" /></Link>
          </div>
        </div>
      </header>

      <section id="workspace" className="relative isolate border-b border-[#D2DBE7] bg-[#E9EEF5]">
        <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_82%_18%,rgba(77,111,159,0.15),transparent_36%),linear-gradient(120deg,rgba(255,255,255,0.35),transparent_55%)]" />
        <div className="mx-auto grid max-w-[1260px] items-center gap-14 px-5 py-16 sm:px-8 sm:py-20 lg:grid-cols-[0.82fr_1.18fr] lg:gap-12 lg:py-24">
          <div className="max-w-[530px]">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-[#C9D5E4] bg-[#DDE6F1] px-3.5 py-2 text-[9px] font-bold uppercase tracking-[0.15em] text-[#35547D]"><span className="h-1.5 w-1.5 rounded-full bg-[#315F9D]" /> One connected customer workspace</div>
            <h1 className="text-[42px] font-bold leading-[1.06] tracking-[-0.06em] text-[#14233A] sm:text-[54px] lg:text-[62px]">Turn every customer conversation into a <span className="text-[#315F9D]">clear next step.</span></h1>
            <p className="mt-6 max-w-[470px] text-[14px] leading-7 text-[#53647B] sm:text-[15px]">Tynato brings lead management, team follow-ups and call insights into one organised workspace—so your team can stay aligned and keep customer work moving.</p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link href="/login" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-[#1D3D6B] px-5 text-[12px] font-bold text-white shadow-[0_9px_22px_rgba(29,61,107,0.22)] transition hover:-translate-y-0.5 hover:bg-[#173356] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D3D6B]">Get started <Icon name="arrow" className="h-4 w-4" /></Link>
              <a href="#capabilities" className="inline-flex min-h-12 items-center justify-center rounded-lg border border-[#C4CFDE] bg-[#F5F7FA] px-5 text-[12px] font-bold text-[#344B6B] transition hover:border-[#9FB2CC] hover:bg-white">Explore capabilities</a>
            </div>
            <div className="mt-8 flex flex-wrap gap-x-5 gap-y-3 text-[10px] font-semibold text-[#586A83]">{['Clear lead ownership', 'Connected follow-ups', 'Useful call insights'].map((item) => <span key={item} className="inline-flex items-center gap-2"><span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#D4E0EF] text-[#244B80]"><Icon name="check" className="h-3 w-3" /></span>{item}</span>)}</div>
          </div>
          <div className="lg:pl-2"><WorkspacePreview /><p className="mt-6 text-center text-[9px] font-semibold tracking-[0.02em] text-[#6E7D92]">A clearer view of the work your team manages every day.</p></div>
        </div>
      </section>

      <section className="border-b border-[#D2DBE7] bg-[#DDE5EF]">
        <div className="mx-auto grid max-w-[1260px] gap-4 px-5 py-7 sm:grid-cols-3 sm:px-8">
          {[
            { icon: 'leads' as const, title: 'Customer context', detail: 'Keep lead details and activity together.' },
            { icon: 'calendar' as const, title: 'Consistent follow-up', detail: 'Make ownership and next actions visible.' },
            { icon: 'chart' as const, title: 'Conversation insight', detail: 'Bring call outcomes into the workflow.' },
          ].map((item, index) => <div key={item.title} className={`flex items-center gap-3 px-2 sm:px-5 ${index > 0 ? 'sm:border-l sm:border-[#C5D0DE]' : ''}`}><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#C8D4E3] bg-[#F4F7FA] text-[#244B80] shadow-sm"><Icon name={item.icon} /></span><span><span className="block text-[11px] font-bold text-[#263A57]">{item.title}</span><span className="mt-1 block text-[10px] font-medium text-[#64758C]">{item.detail}</span></span></div>)}
        </div>
      </section>

      <section id="capabilities" className="bg-[#F2F5F9]">
        <div className="mx-auto max-w-[1260px] px-5 py-20 sm:px-8 sm:py-24">
          <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between"><div className="max-w-[650px]"><p className="text-[9px] font-bold uppercase tracking-[0.18em] text-[#42638F]">One workspace. Connected work.</p><h2 className="mt-4 text-[31px] font-bold leading-[1.15] tracking-[-0.05em] text-[#17243B] sm:text-[40px]">Everything your team needs to keep the relationship moving.</h2></div><p className="max-w-[350px] text-[12px] leading-6 text-[#5C6D84]">Bring the important parts of customer work together, without losing the context between conversations.</p></div>
          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {capabilities.map((item) => <article key={item.number} className="group rounded-2xl border border-[#D5DEE9] bg-[#FBFCFE] p-6 shadow-[0_5px_18px_rgba(23,36,59,0.045)] transition duration-200 hover:-translate-y-1 hover:border-[#AFC1D8] hover:bg-white hover:shadow-[0_18px_38px_rgba(31,55,91,0.11)]"><div className="flex items-center justify-between"><span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#DEE7F2] text-[#244B80] transition group-hover:bg-[#1D3D6B] group-hover:text-white"><Icon name={item.icon} /></span><span className="text-[9px] font-bold tracking-[0.14em] text-[#8493A8]">{item.number}</span></div><h3 className="mt-7 text-[14px] font-bold tracking-[-0.02em] text-[#263A57]">{item.title}</h3><p className="mt-2 text-[11px] leading-6 text-[#64758B]">{item.description}</p><div className="mt-6 h-px w-9 bg-[#A9BCD5] transition-all group-hover:w-14 group-hover:bg-[#315F9D]" /></article>)}
          </div>
        </div>
      </section>

      <section id="approach" className="border-y border-[#263F61] bg-[#1B304D]">
        <div className="mx-auto grid max-w-[1260px] gap-10 px-5 py-20 sm:px-8 sm:py-24 md:grid-cols-[0.75fr_1.25fr] md:items-center">
          <div className="max-w-[390px]"><p className="text-[9px] font-bold uppercase tracking-[0.18em] text-[#9EB6D5]">A simple working rhythm</p><h2 className="mt-4 text-[31px] font-bold leading-[1.15] tracking-[-0.05em] text-white sm:text-[38px]">From first contact to the next conversation.</h2><p className="mt-4 text-[12px] leading-6 text-[#B6C3D4]">Keep the hand-off clear at every stage, with the context your team needs close at hand.</p></div>
          <div className="grid gap-3 sm:grid-cols-3">{workflow.map((item, index) => <article key={item.step} className="relative rounded-2xl border border-white/15 bg-[#263E5E] p-5 shadow-[0_10px_25px_rgba(5,16,31,0.12)]"><div className="flex items-center justify-between"><span className="flex h-8 w-8 items-center justify-center rounded-full border border-[#6D86A7] bg-[#314D70] text-[10px] font-bold text-white">{item.step}</span>{index < workflow.length - 1 && <span className="hidden text-[#9EB6D5] sm:block"><Icon name="arrow" className="h-4 w-4" /></span>}</div><h3 className="mt-6 text-[13px] font-bold text-white">{item.title}</h3><p className="mt-2 text-[10px] leading-5 text-[#C0CCDA]">{item.body}</p></article>)}</div>
        </div>
      </section>

      <HomepagePricingSection />

      <section className="bg-[#E9EEF5]">
        <div className="mx-auto max-w-[1260px] px-5 py-16 sm:px-8 sm:py-20"><div className="relative overflow-hidden rounded-[24px] border border-[#284A77] bg-[#213F68] px-6 py-10 text-white shadow-[0_22px_50px_rgba(25,48,79,0.20)] sm:px-10 sm:py-12 lg:px-14"><div className="absolute -right-20 -top-28 h-72 w-72 rounded-full border border-white/10" /><div className="absolute -right-4 -top-14 h-56 w-56 rounded-full border border-white/10" /><div className="absolute -bottom-32 right-[28%] h-64 w-64 rounded-full bg-[#7193BD]/10 blur-3xl" /><div className="relative flex flex-col gap-7 md:flex-row md:items-center md:justify-between"><div className="max-w-[650px]"><p className="text-[9px] font-bold uppercase tracking-[0.18em] text-[#B4C7E0]">Tynato CRM</p><h2 className="mt-3 text-[28px] font-bold leading-tight tracking-[-0.045em] sm:text-[36px]">Make the next customer conversation count.</h2><p className="mt-3 text-[12px] leading-6 text-[#D0DCEB]">Bring leads, follow-ups and call insights into one connected workspace.</p></div><Link href="/login" className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 self-start rounded-lg bg-[#F1F4F8] px-5 text-[11px] font-bold text-[#1D3D6B] transition hover:-translate-y-0.5 hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white md:self-center">Open Tynato <Icon name="arrow" className="h-4 w-4" /></Link></div></div></div>
      </section>

      <footer className="border-t border-[#D0D9E5] bg-[#E1E7F0]"><div className="mx-auto flex max-w-[1260px] flex-col gap-4 px-5 py-7 sm:px-8 md:flex-row md:items-center md:justify-between"><Brand compact /><p className="text-[10px] font-medium text-[#5F7087]">Lead management · Team follow-ups · Call insights</p><p className="text-[10px] text-[#738198]">© {new Date().getFullYear()} Tynato. All rights reserved.</p></div></footer>
    </main>
  )
}
