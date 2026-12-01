'use client'

import { LeadsListPage } from './LeadsListPage'
import { ManualUpload } from './ManualUpload'

export default function ManualLeadsPage() {
  return (
    <LeadsListPage
      title="Custom Leads"
      subtitle="Upload and manage custom lead data."
      path="/custom-leads"
      defaults={{ source: 'import', q: '', status: '' }}
      emptyText="No Custom Leads found."
      upload={(ctx) => <ManualUpload onImported={ctx.reload} />}
    />
  )
}