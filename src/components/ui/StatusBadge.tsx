import { cn } from '@/lib/utils'

type Tone = 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'aubergine' | 'orange'

const TONE_CLASSES: Record<Tone, string> = {
  success: 'bg-[var(--status-success-bg)] text-[var(--status-success)] border-[var(--status-success)]/25',
  warning: 'bg-[var(--status-warning-bg)] text-[var(--status-warning)] border-[var(--status-warning)]/25',
  danger: 'bg-[var(--status-danger-bg)] text-[var(--status-danger)] border-[var(--status-danger)]/25',
  info: 'bg-[var(--status-info-bg)] text-[var(--status-info)] border-[var(--status-info)]/25',
  neutral: 'bg-[var(--bg-surface-hover)] text-[var(--text-secondary)] border-[var(--border-default)]',
  aubergine: 'bg-[var(--brand-aubergine)]/12 text-[var(--brand-aubergine)] border-[var(--brand-aubergine)]/25',
  orange: 'bg-[var(--brand-orange-soft)] text-[var(--brand-orange)] border-[var(--brand-orange)]/25',
}

const STATUS_TONE_MAP: Record<string, Tone> = {
  // General
  active: 'success',
  inactive: 'neutral',
  archived: 'neutral',
  confirmed: 'info',
  draft: 'neutral',
  cancelled: 'danger',
  pending: 'warning',
  // Stock health
  'in stock': 'success',
  'low stock': 'warning',
  'out of stock': 'danger',
  // Purchases & Sales
  sent: 'info',
  'partially received': 'warning',
  received: 'success',
  'partially fulfilled': 'warning',
  fulfilled: 'success',
  packed: 'aubergine',
  shipped: 'info',
  'in transit': 'info',
  in_transit: 'info',
  delivered: 'success',
  // Invoices & Bills
  paid: 'success',
  'partially paid': 'warning',
  unpaid: 'warning',
  overdue: 'danger',
  // Serial & Batch
  reserved: 'orange',
  sold: 'aubergine',
  returned: 'info',
  damaged: 'danger',
  'expiring soon': 'warning',
  expired: 'danger',
  depleted: 'neutral',
}

export function StatusBadge({
  status,
  tone,
  className,
}: {
  status: string
  tone?: Tone
  className?: string
}) {
  const resolvedTone = tone ?? STATUS_TONE_MAP[status.toLowerCase()] ?? 'neutral'
  const label = status === 'in_transit' ? 'In Transit' : status
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-[4px] border px-2 py-0.5 text-[11px] font-medium capitalize tracking-tight',
        TONE_CLASSES[resolvedTone],
        className
      )}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-85" />
      {label}
    </span>
  )
}
