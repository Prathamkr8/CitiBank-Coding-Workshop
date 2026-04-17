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
  MenuItem,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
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

const STATUSES = ['enrolled', 'in_progress', 'completed', 'cancelled']

const EMPTY = {
  employee_id: '',
  training_name: '',
  provider: '',
  category: '',
  completion_date: '',
  status: 'enrolled',
  certification: '',
  hours: '',
}

export default function Training() {
  const { user, isManager } = useAuth()
  const [items, setItems] = useState([])
  const [employees, setEmployees] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [dialog, setDialog] = useState({ open: false, mode: 'create', record: null })
  const [form, setForm] = useState(EMPTY)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const [confirm, setConfirm] = useState({ open: false, id: null })

  const load = () => {
    setLoading(true)
    const params = {}
    if (query) params.q = query
    if (statusFilter) params.status = statusFilter
    Promise.all([api.get('/training', { params }), api.get('/employees')])
      .then(([t, e]) => {
        setItems(t.data)
        setEmployees(e.data)
      })
      .catch((e) => setError(extractError(e)))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, statusFilter])

  const openCreate = () => {
    setForm({ ...EMPTY, employee_id: user?.employee_id || '' })
    setFormError('')
    setDialog({ open: true, mode: 'create', record: null })
  }

  const openEdit = (record) => {
    setForm({
      ...EMPTY,
      ...record,
      provider: record.provider || '',
      category: record.category || '',
      certification: record.certification || '',
      hours: record.hours ?? '',
      completion_date: record.completion_date ? record.completion_date.slice(0, 10) : '',
    })
    setFormError('')
    setDialog({ open: true, mode: 'edit', record })
  }

  const save = async () => {
    setSaving(true)
    setFormError('')
    try {
      const payload = { ...form }
      if (!payload.completion_date) payload.completion_date = null
      if (payload.hours === '') payload.hours = null
      if (dialog.mode === 'create') {
        await api.post('/training', payload)
      } else {
        await api.put(`/training/${dialog.record.id}`, payload)
      }
      setDialog({ open: false, mode: 'create', record: null })
      load()
    } catch (e) {
      setFormError(extractError(e, 'Could not save training'))
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    setSaving(true)
    try {
      await api.delete(`/training/${confirm.id}`)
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
        title="Training & Certifications"
        subtitle="Track learning activities completed by every employee"
        actions={
          <Button variant="contained" startIcon={<AddIcon />} onClick={openCreate}>
            Log training
          </Button>
        }
      />

      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>{error}</Alert>}

      <Card sx={{ p: 2, mb: 2 }}>
        <Grid container spacing={2}>
          <Grid item xs={12} sm={7}>
            <TextField label="Search (name, provider, category)" value={query} onChange={(e) => setQuery(e.target.value)} fullWidth size="small" />
          </Grid>
          <Grid item xs={12} sm={5}>
            <TextField select label="Status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} fullWidth size="small">
              <MenuItem value="">All statuses</MenuItem>
              {STATUSES.map((s) => <MenuItem key={s} value={s}>{s.replace('_', ' ')}</MenuItem>)}
            </TextField>
          </Grid>
        </Grid>
      </Card>

      {loading ? (
        <Box display="flex" justifyContent="center" p={4}><CircularProgress /></Box>
      ) : items.length === 0 ? (
        <Alert severity="info">No training records match your filters.</Alert>
      ) : (
        <Card>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Employee</TableCell>
                  <TableCell>Training</TableCell>
                  <TableCell>Provider</TableCell>
                  <TableCell>Category</TableCell>
                  <TableCell>Hours</TableCell>
                  <TableCell>Completed</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {items.map((t) => (
                  <TableRow key={t.id} hover>
                    <TableCell>
                      <Typography variant="body2" fontWeight={600}>{t.first_name} {t.last_name}</Typography>
                      <Typography variant="caption" color="text.secondary">{t.department}</Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2">{t.training_name}</Typography>
                      {t.certification && <Typography variant="caption" color="text.secondary">Cert: {t.certification}</Typography>}
                    </TableCell>
                    <TableCell>{t.provider || '—'}</TableCell>
                    <TableCell>{t.category || '—'}</TableCell>
                    <TableCell>{t.hours ?? '—'}</TableCell>
                    <TableCell>{t.completion_date || '—'}</TableCell>
                    <TableCell><StatusChip value={t.status} /></TableCell>
                    <TableCell align="right">
                      <Tooltip title="Edit"><IconButton size="small" onClick={() => openEdit(t)}><EditIcon fontSize="small" /></IconButton></Tooltip>
                      {isManager && (
                        <Tooltip title="Delete">
                          <IconButton size="small" color="error" onClick={() => setConfirm({ open: true, id: t.id })}>
                            <DeleteIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Card>
      )}

      <Dialog open={dialog.open} onClose={() => setDialog({ open: false, mode: 'create', record: null })} fullWidth maxWidth="sm">
        <DialogTitle>{dialog.mode === 'create' ? 'Log training activity' : 'Edit training record'}</DialogTitle>
        <DialogContent>
          {formError && <Alert severity="error" sx={{ mb: 2 }}>{formError}</Alert>}
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField select label="Employee" value={form.employee_id} onChange={onField('employee_id')} required fullWidth>
              {employees.map((e) => (
                <MenuItem key={e.id} value={e.id}>{e.first_name} {e.last_name} — {e.department}</MenuItem>
              ))}
            </TextField>
            <TextField label="Training name" value={form.training_name} onChange={onField('training_name')} required fullWidth />
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField label="Provider" value={form.provider} onChange={onField('provider')} fullWidth />
              <TextField label="Category" value={form.category} onChange={onField('category')} fullWidth />
            </Stack>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField label="Completion date" type="date" InputLabelProps={{ shrink: true }} value={form.completion_date} onChange={onField('completion_date')} fullWidth />
              <TextField label="Hours" type="number" value={form.hours} onChange={onField('hours')} fullWidth />
            </Stack>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField select label="Status" value={form.status} onChange={onField('status')} fullWidth>
                {STATUSES.map((s) => <MenuItem key={s} value={s}>{s.replace('_', ' ')}</MenuItem>)}
              </TextField>
              <TextField label="Certification" value={form.certification} onChange={onField('certification')} fullWidth />
            </Stack>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialog({ open: false, mode: 'create', record: null })}>Cancel</Button>
          <Button variant="contained" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
        </DialogActions>
      </Dialog>

      <ConfirmDialog
        open={confirm.open}
        title="Delete training record?"
        message="This record will be permanently removed."
        onConfirm={remove}
        onClose={() => setConfirm({ open: false, id: null })}
        loading={saving}
      />
    </Box>
  )
}
