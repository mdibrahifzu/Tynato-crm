'use client'

import { CampaignFilter } from './CampaignFilter'
import { LeadsListPage } from './LeadsListPage'

export default function MetaLeadsPage() {
  return (
    <LeadsListPage
      title="Leads"
      subtitle="Leads arriving automatically from your Meta lead forms."
      path="/meta/leads"
      defaults={{ q: '', status: '', campaign_id: '', form_id: '' }}
      emptyText="No Meta leads found."
      header={(ctx) => <CampaignFilter filters={ctx.filters} setFilter={ctx.setFilter} />}
    />
  )
}