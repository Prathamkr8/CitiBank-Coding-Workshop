import { useEffect, useState } from 'react'
import {
  Alert,
  Box,
  Button,
  Card,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Grid,
  IconButton,
  MenuItem,
  Rating,
  Stack,
  Switch,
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

const STATUSES = ['draft', 'submitted', 'completed']

const EMPTY = {
  employee_id: '',
  reviewer_id: '',
  review_period: '',
  overall_rating: 3,
  strengths: '',
  areas_for_improvement: '',
  comments: '',
  promotion_ready: false,
  review_date: new Date().toISOString().slice(0, 10),
  status: 'draft',
}

export default function Reviews() {
  const { isManager } = useAuth()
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
    Promise.all([api.get('/reviews', { params }), api.get('/employees')])
      .then(([r, e]) => {
        setItems(r.data)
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
    setForm(EMPTY)
    setFormError('')
    setDialog({ open: true, mode: 'create', record: null })
  }

  const openEdit = (record) => {
    setForm({
      ...EMPTY,
      ...record,
      reviewer_id: record.reviewer_id || '',
      strengths: record.strengths || '',
      areas_for_improvement: record.areas_for_improvement || '',
      comments: record.comments || '',
      review_date: record.review_date ? record.review_date.slice(0, 10) : EMPTY.review_date,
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
      if (!payload.reviewer_id) delete payload.reviewer_id
      if (dialog.mode === 'create') {
        await api.post('/reviews', payload)
      } else {
        await api.put(`/reviews/${dialog.record.id}`, payload)
      }
      closeDialog()
      load()
    } catch (e) {
      setFormError(extractError(e, 'Could not save review'))
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    setSaving(true)
    try {
      await api.delete(`/reviews/${confirm.id}`)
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
        title="Performance Reviews"
        subtitle="Ratings and feedback history across the organization"
        actions={
          isManager && (
            <Button variant="contained" startIcon={<AddIcon />} onClick={openCreate}>
              New review
            </Button>
          )
        }
      />

      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>{error}</Alert>}

      <Card sx={{ p: 2, mb: 2 }}>
        <TextField
          select label="Filter by status" size="small" sx={{ minWidth: 220 }}
          value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}
        >
          <MenuItem value="">All statuses</MenuItem>
          {STATUSES.map((s) => <MenuItem key={s} value={s}>{s}</MenuItem>)}
        </TextField>
      </Card>

      {loading ? (
        <Box display="flex" justifyContent="center" p={4}><CircularProgress /></Box>
      ) : items.length === 0 ? (
        <Alert severity="info">No reviews yet.</Alert>
      ) : (
        <Card>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Employee</TableCell>
                  <TableCell>Period</TableCell>
                  <TableCell>Rating</TableCell>
                  <TableCell>Promotion-ready</TableCell>
                  <TableCell>Date</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {items.map((r) => (
                  <TableRow key={r.id} hover>
                    <TableCell>
                      <Typography variant="body2" fontWeight={600}>
                        {r.first_name} {r.last_name}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">{r.department}</Typography>
                    </TableCell>
                    <TableCell>{r.review_period}</TableCell>
                    <TableCell>
                      <Rating value={r.overall_rating} readOnly size="small" />
                    </TableCell>
                    <TableCell>
                      {r.promotion_ready ? <Chip size="small" color="success" label="Yes" /> : <Chip size="small" label="No" variant="outlined" />}
                    </TableCell>
                    <TableCell>{r.review_date}</TableCell>
                    <TableCell><StatusChip value={r.status} /></TableCell>
                    <TableCell align="right">
                      {isManager && (
                        <>
                          <Tooltip title="Edit">
                            <IconButton size="small" onClick={() => openEdit(r)}>
                              <EditIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                          <Tooltip title="Delete">
                            <IconButton size="small" color="error" onClick={() => setConfirm({ open: true, id: r.id })}>
                              <DeleteIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        </>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Card>
      )}

      <Dialog open={dialog.open} onClose={closeDialog} fullWidth maxWidth="md">
        <DialogTitle>{dialog.mode === 'create' ? 'New performance review' : 'Edit review'}</DialogTitle>
        <DialogContent>
          {formError && <Alert severity="error" sx={{ mb: 2 }}>{formError}</Alert>}
          <Grid container spacing={2} sx={{ mt: 0.5 }}>
            <Grid item xs={12} sm={6}>
              <TextField select label="Employee" value={form.employee_id} onChange={onField('employee_id')} required fullWidth>
                {employees.map((e) => (
                  <MenuItem key={e.id} value={e.id}>{e.first_name} {e.last_name} — {e.department}</MenuItem>
                ))}
              </TextField>
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField select label="Reviewer (optional)" value={form.reviewer_id} onChange={onField('reviewer_id')} fullWidth>
                <MenuItem value="">None</MenuItem>
                {employees.map((e) => (
                  <MenuItem key={e.id} value={e.id}>{e.first_name} {e.last_name}</MenuItem>
                ))}
              </TextField>
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField label="Review period" placeholder="e.g. 2026 Q1" value={form.review_period} onChange={onField('review_period')} required fullWidth />
            </Grid>
            <Grid item xs={12} sm={3}>
              <TextField label="Review date" type="date" InputLabelProps={{ shrink: true }} value={form.review_date} onChange={onField('review_date')} fullWidth />
            </Grid>
            <Grid item xs={12} sm={3}>
              <TextField select label="Status" value={form.status} onChange={onField('status')} fullWidth>
                {STATUSES.map((s) => <MenuItem key={s} value={s}>{s}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid item xs={12}>
              <Stack direction="row" spacing={2} alignItems="center">
                <Typography variant="body2">Overall rating</Typography>
                <Rating value={Number(form.overall_rating)} onChange={(_, v) => setForm((p) => ({ ...p, overall_rating: v || 1 }))} />
                <FormControlLabel
                  control={<Switch checked={Boolean(form.promotion_ready)} onChange={(e) => setForm((p) => ({ ...p, promotion_ready: e.target.checked }))} />}
                  label="Promotion ready"
                  sx={{ ml: 3 }}
                />
              </Stack>
            </Grid>
            <Grid item xs={12}>
              <TextField label="Strengths" multiline minRows={2} value={form.strengths} onChange={onField('strengths')} fullWidth />
            </Grid>
            <Grid item xs={12}>
              <TextField label="Areas for improvement" multiline minRows={2} value={form.areas_for_improvement} onChange={onField('areas_for_improvement')} fullWidth />
            </Grid>
            <Grid item xs={12}>
              <TextField label="Comments" multiline minRows={2} value={form.comments} onChange={onField('comments')} fullWidth />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={closeDialog}>Cancel</Button>
          <Button variant="contained" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
        </DialogActions>
      </Dialog>

      <ConfirmDialog
        open={confirm.open}
        title="Delete review?"
        message="This review will be permanently removed."
        onConfirm={remove}
        onClose={() => setConfirm({ open: false, id: null })}
        loading={saving}
      />
    </Box>
  )
}
