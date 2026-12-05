import type { Metadata } from 'next'
import { AlsoShipped, CaseEnd, CaseHeader, Highlight, Quote, ShortVersion } from '@/components/case/CaseParts'
import { RulesBuilderDemo } from '@/components/demos/RulesBuilderDemo'
import { JobFlowDiagram } from '@/components/demos/JobFlowDiagram'
import { JobTrackerDemo } from '@/components/demos/JobTrackerDemo'
import { StripeOnboardingFlow } from '@/components/demos/StripeOnboardingFlow'
import { BalanceCarryoverDemo } from '@/components/demos/BalanceCarryoverDemo'
import { TimezoneDemo } from '@/components/demos/TimezoneDemo'
import { GLSyncDemo } from '@/components/demos/GLSyncDemo'
import { AccountingPeriodDemo } from '@/components/demos/AccountingPeriodDemo'
import { S3UploadFlow } from '@/components/demos/S3UploadFlow'
import { SavedTabsDemo } from '@/components/demos/SavedTabsDemo'

export const metadata: Metadata = {
  title: 'Entendre Finance · Case study · Akshay Kumar',
  description: 'Joined pre-launch; grew from implementing specs to owning billing, background jobs and financial reporting for a double-entry crypto accounting platform.',
}

export default function EntendreCaseStudy() {
  return (
    <>
      <CaseHeader
        years="2023–2025"
        name="Entendre Finance"
        href="https://entendre.finance"
        lede="Joined pre-launch as an early engineer, and grew from implementing specs to owning billing, background jobs and financial reporting."
        meta={[
          ['Role', 'Full-stack engineer'],
          ['Product', 'Double-entry crypto accounting (acquired by MoonPay)'],
          ['Stack', 'Next.js, Node.js, MongoDB, AWS'],
        ]}
      />

      <ShortVersion
        situation="Transactions flow in from dozens of wallets and exchanges, each in a different format, and accountants have to turn them into proper journal entries."
        problem="Classifying thousands of transactions by hand is slow, error-prone and doesn't scale."
        did="Built the rules engine that classifies them automatically. Owned background jobs, Stripe billing and financial reporting. Shipped timezone-aware accounting periods and QuickBooks and Xero sync."
        outcome="A full accounting platform with reliable background jobs at scale, a seamless billing lifecycle and accurate reporting. The rules engine significantly reduced manual classification work."
      />

      <Quote
        text="Akshay accomplished lots of projects for us under some tight deadlines. He can ramp up quickly and knows the entire stack."
        name="Omar Khattab"
        role="Founding engineer, Entendre Finance"
      />

      <Highlight
        n={1}
        title="Rules engine"
        problem="Accountants were classifying the same kinds of transactions over and over, by hand."
        built="A visual condition builder: rules like “if the source wallet is X and the amount is over Y, it's revenue”, with AND/OR logic. Users preview the matching transactions and the journal entries before committing, and can schedule rules to run on their own. Rules are stored as declarative JSON."
        matters="Define a rule once and the system applies it across the whole history. Rules stay auditable and run predictably."
      >
        <RulesBuilderDemo />
      </Highlight>

      <Highlight
        n={2}
        title="Background jobs"
        problem="Backfills, asset snapshots and reconciliation run for minutes or hours, and long jobs fail."
        built="Pipelines with retries and failure recovery. Jobs start from anywhere in the app (a sheet, a modal, a bulk action) and show progress inline. Navigate away and they move to a global tracker, where they can be paused or cancelled."
        matters="No silent failures, and users never lose track of work that's still running."
      >
        <JobFlowDiagram />
        <JobTrackerDemo />
      </Highlight>

      <Highlight
        n={3}
        title="Stripe billing"
        problem="Billing has to be right every time, including the awkward cases."
        built="The full subscription lifecycle: trials, plan enforcement and upgrades, plus failed payments, mid-cycle plan changes and usage-based billing."
        matters="Customers are charged correctly, and the edge cases are handled before anyone hits them."
      >
        <StripeOnboardingFlow />
      </Highlight>

      <Highlight
        n={4}
        title="Financial reporting"
        problem="Computing reports from raw journal entries gets slower with every transaction."
        built="Balances are pre-computed when a period closes and carried forward as the next period's opening balance. Balance sheet, trial balance and income statement, with timezone-aware filters and CSV export."
        matters="Reports are instant, however many transactions there are."
      >
        <BalanceCarryoverDemo />
      </Highlight>

      <AlsoShipped
        items={[
          { title: 'Multi-timezone accounting', line: 'Firms set their own end-of-day. Changing it shows exactly which periods and entries are affected before anything is re-classified.', demo: <TimezoneDemo /> },
          { title: 'QuickBooks and Xero sync', line: 'One service for authentication, field mapping and error recovery across both.', demo: <GLSyncDemo /> },
          { title: 'Accounting periods', line: 'Journal entry rollups for period closes, on-demand balance recalculation, impairment workflows with audit trails.', demo: <AccountingPeriodDemo /> },
          { title: 'File uploads', line: 'Straight to S3 with presigned URLs; S3 events trigger a Lambda that updates the database.', demo: <S3UploadFlow /> },
          { title: 'Saved tabs', line: 'Workspaces (filters, columns, view settings) saved to the database, loaded instantly from local storage.', demo: <SavedTabsDemo /> },
          { title: 'Filtering', line: 'One filter system across every view, built from small, unit-tested helpers.' },
          { title: 'Data tables', line: 'Server-side multi-column sorting, infinite scroll, inline actions, custom cells for currencies and debits/credits.' },
          { title: 'API layer', line: 'TanStack Query with centralised keys, and a JWT and refresh-token flow.' },
        ]}
      />

      <CaseEnd next={{ href: '/case-studies/poplink', name: 'Poplink Ads', label: 'Next case study' }} />
    </>
  )
}
