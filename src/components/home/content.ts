export const EMAIL = 'akshay.nm92@gmail.com'

export const TICKER_EVENTS = [
  'PaymentCaptured', 'FileStored', 'PlanApproved', 'TestsPassed', 'MigrationApplied', 'UserNotified',
  'InvoiceIssued', 'AccessGranted', 'JobRetried', 'WebhookVerified', 'ChangeVerified', 'ReportGenerated',
]

export const SHIFT = [
  ['Planning & research', 'Took weeks, so it was skipped to hit the release', 'Takes hours, so every change starts with a plan'],
  ['Tests', '"You should write tests," said in public, skipped in private', 'Written first, for every change, without the grind'],
  ['Commit hygiene', 'Rare. "wip", "fix", "fix again"', 'Small, single-purpose commits that explain why'],
  ['The result', 'Speed paid for with bugs and tech debt', 'Speed without the debt'],
] as const

export const LOG_THEN = [['a91f3c2', 'final fix for real'], ['77d02be', 'fix again'], ['3c5e9a1', 'hotfix prod'], ['e0b4417', 'wip'], ['19ac6d0', 'stuff']] as const
export const LOG_NOW = [
  ['4be81f0', 'feat(billing): retry failed charges with idempotency key'],
  ['c27a9d3', 'test(billing): cover duplicate webhook delivery'],
  ['8f10e6a', 'refactor(billing): move Stripe behind a payment port'],
  ['d5c3b72', 'docs(adr): decide retries over manual reconciliation'],
] as const

export const SERVICES = [
  { tag: 'web apps', title: 'Web apps, from intent to production', event: 'IntentCaptured → AppShipped', points: ['Full-stack: React/Next.js, Node, TypeScript', 'Domain model and boundaries agreed first', 'Tests written before the code'] },
  { tag: 'ai workflows', title: 'AI-driven development, kept on track', event: 'PlanApproved → ChangeVerified', points: ['Workflows where AI builds fast without drifting', 'Plans, guardrails and review checkpoints', 'Your team keeps control of the design'] },
  { tag: 'reliability', title: 'A SaaS with no awkward moments', event: 'RiskFound → RiskRemoved', points: ['Billing, background jobs, migrations, deploys', 'The parts that break in front of customers, made boring', 'One accountable person who owns the outcome'] },
]

export const PAIRS = [
  ['Charge each customer exactly once', 'PaymentCaptured', 'idempotency key on every charge'],
  ["Never lose a user's upload", 'FileStored', 'checksum verified before success is shown'],
  ['Ship AI-written code safely', 'PlanApproved → TestsPassed', 'no merge without both'],
  ['Deploy without downtime', 'MigrationApplied', 'reversible, tested on a copy first'],
  ['Tell users when a job fails', 'JobFailed → UserNotified', 'no silent failures'],
] as const

export const PRINCIPLES = [
  ['Plan first', 'The plan is the cheapest place to fix a mistake.'],
  ['Event-driven', 'Like double-entry, every change carries its own check.'],
  ['Clear boundaries (DDD)', 'Each part owns its rules. Nothing leaks.'],
  ['Inversion of control', 'Swap a provider without rewriting the product.'],
] as const

export const WORK = [
  { slug: 'entendre', name: 'Entendre Finance', meta: 'full-stack engineer · 2023–2025', events: [['2023', 'JoinedPreLaunch'], ['····', 'RulesEngineUIShipped'], ['····', 'BackgroundJobsOwned'], ['····', 'StripeBillingLive'], ['2025', 'ReportingOwned']] },
  { slug: 'poplink', name: 'Poplink Ads', meta: 'founding engineer · 2022', events: [['2022', 'ProductStarted'], ['····', 'ContentAnalysisBuilt'], ['····', 'ContextualTargetingLive'], ['····', 'CookieFreeOverlaysShipped']] },
]

export type Issue = { title: string; sym: string; fix: string; chip: string; bad: string[]; fixing: string[]; ok: string[] }

export const ISSUES: Issue[] = [
  { title: 'Double charges', sym: 'A retried request charges the customer twice.', fix: "Every charge carries an idempotency key, so a retry can't charge again.", chip: 'PaymentCaptured ×1',
    bad: ['POST /charge   200', 'POST /charge   200   ← retry', '✗ customer charged twice'], fixing: ['+ idempotencyKey: order_8f2c', '+ charges.create({ …, idempotencyKey })', '~ replaying retry…'], ok: ['POST /charge   200', 'POST /charge   200   (replayed)', '✓ PaymentCaptured ×1'] },
  { title: 'Silent job failures', sym: 'A nightly job dies and nobody finds out for a week.', fix: 'Retries with backoff, and a JobFailed event that always reaches a person.', chip: 'JobFailed → UserNotified',
    bad: ['job sync-invoices', 'status: ??? (no logs)', '✗ failed silently 6 days ago'], fixing: ["+ retry({ attempts: 3, backoff: 'exp' })", '+ on(JobFailed) → notify(owner)', '~ rerunning job…'], ok: ['job sync-invoices   retry 2/3', '✓ JobFailed → UserNotified', '✓ JobSucceeded'] },
  { title: 'AI agent drift', sym: 'The coding agent wanders off the plan and rewrites things nobody asked for.', fix: "A written plan, boundaries it can't cross, and tests it must pass before anything merges.", chip: 'PlanApproved → TestsPassed',
    bad: ['agent: refactor billing', '~ touched 41 files', '✗ changed auth (not in plan)'], fixing: ['+ plan.md: scope = billing only', '+ gate: tests must pass', '~ re-running agent…'], ok: ['agent: refactor billing', '~ touched 6 files, all in plan', '✓ TestsPassed · merged'] },
  { title: 'Risky migrations', sym: 'A schema change locks the table and the app goes down mid-day.', fix: 'Expand, migrate, contract. Reversible steps, rehearsed on a copy of production first.', chip: 'MigrationApplied · 0s downtime',
    bad: ['ALTER TABLE invoices …', 'lock wait 94s', '✗ 503 Service Unavailable'], fixing: ['+ step 1: add column, no lock', '+ step 2: backfill in batches', '+ rehearsed on prod copy'], ok: ['✓ MigrationApplied', 'downtime: 0s', 'rollback: ready'] },
  { title: 'Flaky tests', sym: 'Tests pass, then fail, then pass. Nobody trusts the suite, so nobody runs it.', fix: 'Find the shared state and timing behind each flake, fix it, keep the suite fast.', chip: 'TestsPassed · 50/50 runs',
    bad: ['run 1   ✓ 212 passed', 'run 2   ✗ 3 failed', 'run 3   ✓ 212 passed'], fixing: ['- shared db between tests', '+ isolated fixtures per test', '+ fake clock for timeouts'], ok: ['50 runs   ✓ 215 passed', 'flaky: 0', 'time: 38s'] },
]
