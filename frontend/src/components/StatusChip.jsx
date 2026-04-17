import { Chip } from '@mui/material'

const COLORS = {
  active: 'success',
  on_leave: 'warning',
  terminated: 'default',
  draft: 'default',
  submitted: 'info',
  completed: 'success',
  not_started: 'default',
  in_progress: 'info',
  on_hold: 'warning',
  enrolled: 'info',
  cancelled: 'default',
  low: 'success',
  medium: 'warning',
  high: 'error',
}

const LABELS = {
  on_leave: 'On leave',
  not_started: 'Not started',
  in_progress: 'In progress',
  on_hold: 'On hold',
}

export default function StatusChip({ value, size = 'small' }) {
  if (!value) return null
  const color = COLORS[value] || 'default'
  const label = LABELS[value] || value.replace(/_/g, ' ')
  return <Chip size={size} color={color} label={label} sx={{ textTransform: 'capitalize' }} />
}
