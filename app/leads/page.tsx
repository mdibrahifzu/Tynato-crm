'use client'

import { Suspense } from 'react'
import MetaLeadsPage from '@/app/components/leads/MetaLeadsPage'

export default function LeadsPage() {
  return (
    <Suspense fallback={null}>
      <MetaLeadsPage />
    </Suspense>
  )
}