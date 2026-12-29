import '@/app/super-admin/super-admin-dark.css'
import { Card, PageHeader } from '@/app/super-admin/_components/ui'

export default function SystemHealthPage() {
  return (
    <section className="sa-dark min-h-screen p-5 sm:p-8">
      <PageHeader
        eyebrow="Platform"
        title="System health"
        description="Infrastructure status for the API, workers, database and email delivery."
      />
      <Card>
        <p className="text-sm text-slate-300">Not connected yet.</p>
        <p className="mt-2 text-sm text-slate-500">
          This page needs a read-only health endpoint that reports the API, the audio and evaluation workers, the
          email queue depth, and Gemini key status per team. It should not expose any secret or customer data.
        </p>
      </Card>
    </section>
  )
}