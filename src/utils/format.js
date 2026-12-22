export function formatINR(amount, compact = false, decimals = 0) {
  const num = Number(amount || 0)
  if (compact) {
    if (Math.abs(num) >= 1e7) return `₹${(num / 1e7).toFixed(2)} Cr`
    if (Math.abs(num) >= 1e5) return `₹${(num / 1e5).toFixed(2)} L`
    if (Math.abs(num) >= 1e3) return `₹${(num / 1e3).toFixed(1)}K`
  }
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(num)
}

export function formatINR3(amount) {
  return formatINR(amount, false, 3)
}

export function formatDate(dateStr) {
  if (!dateStr) return '-'
  const d = new Date(dateStr.length === 10 ? `${dateStr}T00:00:00` : dateStr.replace(' ', 'T'))
  if (Number.isNaN(d.getTime())) return dateStr
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

export function formatDateTime(dateStr) {
  if (!dateStr) return '-'
  const d = new Date(dateStr.includes('T') ? dateStr : `${dateStr.replace(' ', 'T')}Z`)
  if (Number.isNaN(d.getTime())) return dateStr
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export const PO_STATUS_LABELS = {
  all: 'All Status',
  draft: 'Draft',
  pending_approval: 'Pending Approval',
  approved: 'Approved',
  confirmed: 'Confirmed',
  in_transit: 'In Transit',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  active: 'Active',
  partially_paid: 'Partially Paid',
  paid: 'Paid',
  overdue: 'Overdue',
  unpaid: 'Unpaid',
  partial: 'Partial',
  live: 'Live',
  awarded: 'Awarded',
  not_reconciled: 'Not Reconciled',
  reconciled: 'Reconciled',
  deposit: 'Deposit',
  withdrawal: 'Withdrawal',
  partially_approved: 'Partially Approved',
  sent_for_approval: 'Sent for Approval',
  on_hold: 'On Hold',
  initiated: 'Initiated',
  rejected: 'Rejected',
  processed: 'Processed',
  pending: 'Pending',
  loading: 'Loading',
  in_review: 'In Review',
}

export function formatRequestedOn(val) {
  if (!val) return '-'
  const normalized = String(val).includes('T') ? String(val) : String(val).replace(' ', 'T')
  const d = new Date(normalized)
  if (Number.isNaN(d.getTime())) return val
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  })
}

export function statusLabel(status) {
  return PO_STATUS_LABELS[status] || String(status || '').replaceAll('_', ' ')
}

export const NEXT_PO_ACTIONS = {
  draft: [{ status: 'pending_approval', label: 'Submit for Approval', style: 'btn-primary' }],
  pending_approval: [
    { status: 'approved', label: 'Approve PO', style: 'btn-primary' },
    { status: 'draft', label: 'Return to Draft', style: 'btn-secondary' },
  ],
  approved: [{ status: 'in_transit', label: 'Mark In Transit', style: 'btn-primary' }],
  confirmed: [{ status: 'in_transit', label: 'Mark In Transit', style: 'btn-primary' }],
  in_transit: [{ status: 'delivered', label: 'Mark Delivered', style: 'btn-primary' }],
  delivered: [],
  cancelled: [{ status: 'draft', label: 'Reopen as Draft', style: 'btn-secondary' }],
}
