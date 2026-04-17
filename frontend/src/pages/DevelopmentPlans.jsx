import { useEffect, useState } from 'react'
import {
  Alert,
  Box,
  Button,
  Card,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Grid,
  IconButton,
  LinearProgress,
  MenuItem,
  Slider,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material'
import AddIcon from '@mui/icons-material/Add'
import EditIcon from '@mui/icons-material/Edit'
import DeleteIcon from '@mui/icons-material/Delete'
import api, { extractError } from '../services/api.js'
import PageHeader from '../components/PageHeader.jsx'
import StatusChip from '../components/StatusChip.jsx'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import { useAuth } from '../context/AuthContext.jsx'

const STATUSES = ['not_started', 'in_progress', 'completed', 'on_hold']

const EMPTY = {
  employee_id: '',
  title: '',
  description: '',
  goals: '',
  target_date: '',
  progress: 0,
  status: 'not_started',
}

export default function DevelopmentPlans() {
  const { user, isManager } = useAuth()
  const [items, setItems] = useState([])
  const [employees, setEmployees] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [dialog, setDialog] = useState({ open: false, mode: 'create', record: null })
  const [form, setForm] = useState(EMPTY)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const [confirm, setConfirm] = useState({ open: false, id: null })

  const load = () => {
    setLoading(true)
    const params = statusFilter ? { status: statusFilter } : {}
    Promise.all([api.get('/development-plans', { params }), api.get('/employees')])
      .then(([p, e]) => {
        setItems(p.data)
        setEmployees(e.data)
      })
      .catch((e) => setError(extractError(e)))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter])

  const openCreate = () => {
    setForm({ ...EMPTY, employee_id: user?.employee_id || '' })
    setFormError('')
    setDialog({ open: true, mode: 'create', record: null })
  }

  const openEdit = (record) => {
    setForm({
      ...EMPTY,
      ...record,
      description: record.description || '',
      goals: record.goals || '',
      target_date: record.target_date ? record.target_date.slice(0, 10) : '',
    })
    setFormError('')
    setDialog({ open: true, mode: 'edit', record })
  }

  const closeDialog = () => setDialog({ open: false, mode: 'create', record: null })

  const save = async () => {
    setSaving(true)
    setFormError('')
    try {
      const payload = { ...form }
      if (!payload.target_date) payload.target_date = null
      if (dialog.mode === 'create') {
        await api.post('/development-plans', payload)
      } else {
        await api.put(`/development-plans/${dialog.record.id}`, payload)
      }
      closeDialog()
      load()
    } catch (e) {
      setFormError(extractError(e, 'Could not save plan'))
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    setSaving(true)
    try {
      await api.delete(`/development-plans/${confirm.id}`)
      setConfirm({ open: false, id: null })
      load()
    } catch (e) {
      setError(extractError(e))
    } finally {
      setSaving(false)
    }
  }

  const onField = (field) => (e) => setForm((p) => ({ ...p, [field]: e.target.value }))

  return (
    <Box>
      <PageHeader
        title="Development Plans"
        subtitle="Goals and progress for everyone you support"
        actions={
          <Button variant="contained" startIcon={<AddIcon />} onClick={openCreate}>
            New plan
          </Button>
        }
      />

      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>{error}</Alert>}

      <Card sx={{ p: 2, mb: 2 }}>
        <TextField
          select label="Filter by status" size="small" sx={{ minWidth: 220 }}
          value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}
        >
          <MenuItem value="">All statuses</MenuItem>
          {STATUSES.map((s) => <MenuItem key={s} value={s}>{s.replace('_', ' ')}</MenuItem>)}
        </TextField>
      </Card>

      {loading ? (
        <Box display="flex" justifyContent="center" p={4}><CircularProgress /></Box>
      ) : items.length === 0 ? (
        <Alert severity="info">No development plans yet — create one to get started.</Alert>
      ) : (
        <Grid container spacing={2}>
          {items.map((p) => (
            <Grid item xs={12} md={6} lg={4} key={p.id}>
              <Card sx={{ p: 2, height: '100%', display: 'flex', flexDirection: 'column' }}>
                <Stack direction="row" justifyContent="space-between" alignItems="flex-start">
                  <Box>
                    <Typography variant="h6">{p.title}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      {p.first_name} {p.last_name} • {p.department}
                    </Typography>
                  </Box>
                  <StatusChip value={p.status} />
                </Stack>
                {p.description && <Typography variant="body2" sx={{ mt: 1.5 }}>{p.description}</Typography>}
                {p.goals && (
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                    <b>Goals:</b> {p.goals}
                  </Typography>
                )}
                <Box sx={{ mt: 2 }}>
                  <Stack direction="row" justifyContent="space-between" sx={{ mb: 0.5 }}>
                    <Typography variant="caption">Progress</Typography>
                    <Typography variant="caption" fontWeight={600}>{p.progress}%</Typography>
                  </Stack>
                  <LinearProgress variant="determinate" value={p.progress} sx={{ height: 8, borderRadius: 4 }} />
                </Box>
                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mt: 'auto', pt: 2 }}>
                  <Typography variant="caption" color="text.secondary">
                    {p.target_date ? `Due ${p.target_date}` : 'No deadline'}
                  </Typography>
                  <Stack direction="row">
                    <Tooltip title="Edit">
                      <IconButton size="small" onClick={() => openEdit(p)}><EditIcon fontSize="small" /></IconButton>
                    </Tooltip>
                    {isManager && (
                      <Tooltip title="Delete">
                        <IconButton size="small" color="error" onClick={() => setConfirm({ open: true, id: p.id })}>
                          <DeleteIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    )}
                  </Stack>
                </Stack>
              </Card>
            </Grid>
          ))}
        </Grid>
      )}

      <Dialog open={dialog.open} onClose={closeDialog} fullWidth maxWidth="sm">
        <DialogTitle>{dialog.mode === 'create' ? 'New development plan' : 'Edit plan'}</DialogTitle>
        <DialogContent>
          {formError && <Alert severity="error" sx={{ mb: 2 }}>{formError}</Alert>}
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField select label="Employee" value={form.employee_id} onChange={onField('employee_id')} required fullWidth>
              {employees.map((e) => (
                <MenuItem key={e.id} value={e.id}>{e.first_name} {e.last_name} — {e.department}</MenuItem>
              ))}
            </TextField>
            <TextField label="Title" value={form.title} onChange={onField('title')} required fullWidth />
            <TextField label="Description" multiline minRows={2} value={form.description} onChange={onField('description')} fullWidth />
            <TextField label="Goals" multiline minRows={2} value={form.goals} onChange={onField('goals')} fullWidth />
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField label="Target date" type="date" InputLabelProps={{ shrink: true }} value={form.target_date} onChange={onField('target_date')} fullWidth />
              <TextField select label="Status" value={form.status} onChange={onField('status')} fullWidth>
                {STATUSES.map((s) => <MenuItem key={s} value={s}>{s.replace('_', ' ')}</MenuItem>)}
              </TextField>
            </Stack>
            <Box>
              <Typography variant="body2" gutterBottom>Progress: {form.progress}%</Typography>
              <Slider value={Number(form.progress)} onChange={(_, v) => setForm((p) => ({ ...p, progress: v }))} min={0} max={100} step={5} valueLabelDisplay="auto" />
            </Box>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={closeDialog}>Cancel</Button>
          <Button variant="contained" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
        </DialogActions>
      </Dialog>

      <ConfirmDialog
        open={confirm.open}
        title="Delete plan?"
        message="The development plan will be removed."
        onConfirm={remove}
        onClose={() => setConfirm({ open: false, id: null })}
        loading={saving}
      />
    </Box>
  )
}
