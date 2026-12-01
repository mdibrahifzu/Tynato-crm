'use client'

import { Suspense } from 'react'
import ManualLeadsPage from '@/app/components/leads/ManualLeadsPage'

export default function CustomLeadPage() {
  return (
    <Suspense fallback={null}>
      <ManualLeadsPage />
    </Suspense>
  )
}