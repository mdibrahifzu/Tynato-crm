'use client'

import { useEffect, useState } from 'react'
import {
  getDashboardMetrics,
  type DashboardMetrics,
} from '@/app/lib/dashboard-metrics'
import styles from './page.module.css'

const EMPTY_STATS: DashboardMetrics = {
  total_leads: 0,
  meta_leads: 0,
  manual_imported_leads: 0,
  new: 0,
  interested: 0,
  follow_up: 0,
  converted: 0,
  total_users: 0,
  generated_at: '',
}

type Tone = 'blue' | 'green' | 'amber' | 'violet'

type StatCardProps = {
  label: string
  value: number
  description: string
  tone: Tone
}

type ProgressRowProps = {
  label: string
  value: number
  total: number
  tone: Tone
}

function getPercentage(value: number, total: number): number {
  if (total <= 0) return 0
  return Math.min(100, Math.max(0, (value / total) * 100))
}

function formatUpdatedAt(value: string): string | null {
  if (!value) return null

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}

function StatCard({ label, value, description, tone }: StatCardProps) {
  return (
    <article className={styles.statCard}>
      <div className={styles.statCardTop}>
        <p className={styles.statLabel}>{label}</p>
        <span className={`${styles.statIndicator} ${styles[tone]}`} aria-hidden="true" />
      </div>

      <p className={styles.statValue}>{value.toLocaleString()}</p>
      <p className={styles.statDescription}>{description}</p>
    </article>
  )
}

function ProgressRow({ label, value, total, tone }: ProgressRowProps) {
  const percentage = getPercentage(value, total)

  return (
    <div className={styles.progressRow}>
      <div className={styles.progressHeader}>
        <span className={styles.progressLabel}>{label}</span>
        <span className={styles.progressValue}>{value.toLocaleString()}</span>
      </div>

      <div
        className={styles.progressTrack}
        role="progressbar"
        aria-label={`${label} leads`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(percentage)}
      >
        <span
          className={`${styles.progressFill} ${styles[`${tone}Fill`]}`}
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  )
}

function SourceRow({ label, value, total, tone }: ProgressRowProps) {
  const percentage = getPercentage(value, total)

  return (
    <div className={styles.sourceRow}>
      <div className={styles.sourceDetails}>
        <span className={`${styles.sourceDot} ${styles[tone]}`} aria-hidden="true" />
        <span className={styles.sourceLabel}>{label}</span>
        <strong className={styles.sourceValue}>{value.toLocaleString()}</strong>
      </div>

      <div className={styles.sourceTrack} aria-hidden="true">
        <span
          className={`${styles.sourceFill} ${styles[`${tone}Fill`]}`}
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  )
}

export default function DashboardPage() {
  const [stats, setStats] = useState<DashboardMetrics>(EMPTY_STATS)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  useEffect(() => {
    let isMounted = true

    async function loadDashboard() {
      try {
        setLoadError('')
        const data = await getDashboardMetrics()

        if (isMounted) {
          setStats(data)
        }
      } catch (error) {
        console.error('Dashboard metrics could not be loaded:', error)

        if (isMounted) {
          setLoadError('Dashboard information could not be loaded. Please refresh the page.')
        }
      } finally {
        if (isMounted) {
          setLoading(false)
        }
      }
    }

    void loadDashboard()

    return () => {
      isMounted = false
    }
  }, [])

  const updatedAt = formatUpdatedAt(stats.generated_at)
  const interestRate = Math.round(getPercentage(stats.interested, stats.total_leads))
  const conversionRate = Math.round(getPercentage(stats.converted, stats.total_leads))

  return (
    <div className={styles.page}>

      <main className={styles.main}>
        <div className={styles.container}>
          <header className={styles.pageHeader}>
            <div>
              <p className={styles.eyebrow}>Workspace / Overview</p>
              <h1 className={styles.pageTitle}>Dashboard</h1>
              <p className={styles.pageDescription}>
                A clear view of your leads and current sales activity.
              </p>
            </div>

            <div className={styles.headerMeta}>
              <span className={styles.statusDot} aria-hidden="true" />
              <span>CRM overview</span>
              {updatedAt && <span className={styles.updatedAt}>Updated {updatedAt}</span>}
            </div>
          </header>

          {loadError && (
            <div className={styles.errorMessage} role="alert">
              {loadError}
            </div>
          )}

          {loading ? (
            <div className={styles.loadingGrid} aria-label="Loading dashboard" aria-busy="true">
              {Array.from({ length: 4 }).map((_, index) => (
                <div className={styles.loadingCard} key={index} />
              ))}
              <div className={`${styles.loadingCard} ${styles.loadingPanel}`} />
              <div className={`${styles.loadingCard} ${styles.loadingPanel}`} />
            </div>
          ) : (
            <>
              <section className={styles.statsGrid} aria-label="Lead summary">
                <StatCard
                  label="Total leads"
                  value={stats.total_leads}
                  description="All leads in your CRM"
                  tone="blue"
                />
                <StatCard
                  label="Interested"
                  value={stats.interested}
                  description="Leads showing interest"
                  tone="green"
                />
                <StatCard
                  label="Follow-up"
                  value={stats.follow_up}
                  description="Leads requiring attention"
                  tone="amber"
                />
                <StatCard
                  label="Converted"
                  value={stats.converted}
                  description="Leads marked as converted"
                  tone="violet"
                />
              </section>

              <section className={styles.contentGrid} aria-label="Lead activity details">
                <article className={styles.panel}>
                  <div className={styles.panelHeader}>
                    <div>
                      <h2 className={styles.panelTitle}>Lead pipeline</h2>
                      <p className={styles.panelDescription}>
                        Current distribution across lead statuses.
                      </p>
                    </div>
                    <span className={styles.totalBadge}>
                      {stats.total_leads.toLocaleString()} leads
                    </span>
                  </div>

                  <div className={styles.pipelineList}>
                    <ProgressRow label="New" value={stats.new} total={stats.total_leads} tone="blue" />
                    <ProgressRow
                      label="Interested"
                      value={stats.interested}
                      total={stats.total_leads}
                      tone="green"
                    />
                    <ProgressRow
                      label="Follow-up"
                      value={stats.follow_up}
                      total={stats.total_leads}
                      tone="amber"
                    />
                    <ProgressRow
                      label="Converted"
                      value={stats.converted}
                      total={stats.total_leads}
                      tone="violet"
                    />
                  </div>
                </article>

                <article className={styles.panel}>
                  <div className={styles.panelHeader}>
                    <div>
                      <h2 className={styles.panelTitle}>Lead sources</h2>
                      <p className={styles.panelDescription}>
                        Where your leads are coming from.
                      </p>
                    </div>
                  </div>

                  <div className={styles.sourceList}>
                    <SourceRow
                      label="Meta leads"
                      value={stats.meta_leads}
                      total={stats.total_leads}
                      tone="blue"
                    />
                    <SourceRow
                      label="Manual / imported"
                      value={stats.manual_imported_leads}
                      total={stats.total_leads}
                      tone="green"
                    />
                  </div>

                  <div className={styles.panelDivider} />

                  <div className={styles.performanceGrid}>
                    <div>
                      <p className={styles.performanceLabel}>Interest rate</p>
                      <p className={styles.performanceValue}>{interestRate}%</p>
                    </div>
                    <div>
                      <p className={styles.performanceLabel}>Conversion rate</p>
                      <p className={styles.performanceValue}>{conversionRate}%</p>
                    </div>
                    <div className={styles.teamSummary}>
                      <p className={styles.performanceLabel}>Team users</p>
                      <p className={styles.performanceValue}>{stats.total_users.toLocaleString()}</p>
                    </div>
                  </div>
                </article>
              </section>
            </>
          )}
        </div>
      </main>
    </div>
  )
}
