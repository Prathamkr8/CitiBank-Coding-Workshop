import { useEffect, useMemo, useState } from 'react'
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

const STATUSES = ['active', 'on_leave', 'terminated']
const ATTRITION = ['low', 'medium', 'high']

const EMPTY_FORM = {
  first_name: '',
  last_name: '',
  email: '',
  department: '',
  position: '',
  hire_date: new Date().toISOString().slice(0, 10),
  status: 'active',
  attrition_risk: 'low',
  manager_id: '',
}

export default function Employees() {
  const { isManager, isAdmin } = useAuth()
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [deptFilter, setDeptFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [dialog, setDialog] = useState({ open: false, mode: 'create', record: null })
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [confirm, setConfirm] = useState({ open: false, id: null })

  const load = () => {
    setLoading(true)
    const params = {}
    if (query) params.q = query
    if (deptFilter) params.department = deptFilter
    if (statusFilter) params.status = statusFilter
    api
      .get('/employees', { params })
      .then((r) => setItems(r.data))
      .catch((e) => setError(extractError(e)))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, deptFilter, statusFilter])

  const departments = useMemo(
    () => Array.from(new Set(items.map((i) => i.department))).sort(),
    [items]
  )

  const openCreate = () => {
    setForm(EMPTY_FORM)
    setFormError('')
    setDialog({ open: true, mode: 'create', record: null })
  }

  const openEdit = (record) => {
    setForm({
      ...EMPTY_FORM,
      ...record,
      manager_id: record.manager_id || '',
      hire_date: record.hire_date ? record.hire_date.slice(0, 10) : EMPTY_FORM.hire_date,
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
      if (!payload.manager_id) delete payload.manager_id
      if (dialog.mode === 'create') {
        await api.post('/employees', payload)
      } else {
        await api.put(`/employees/${dialog.record.id}`, payload)
      }
      closeDialog()
      load()
    } catch (e) {
      setFormError(extractError(e, 'Could not save employee'))
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    setSaving(true)
    try {
      await api.delete(`/employees/${confirm.id}`)
      setConfirm({ open: false, id: null })
      load()
    } catch (e) {
      setError(extractError(e))
    } finally {
      setSaving(false)
    }
  }

  const onField = (field) => (e) => setForm((prev) => ({ ...prev, [field]: e.target.value }))

  return (
    <Box>
      <PageHeader
        title="Employees"
        subtitle="Directory of all people, with search, filters and CRUD actions"
        actions={
          isManager && (
            <Button variant="contained" startIcon={<AddIcon />} onClick={openCreate}>
              Add employee
            </Button>
          )
        }
      />

      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>{error}</Alert>}

      <Card sx={{ p: 2, mb: 2 }}>
        <Grid container spacing={2}>
          <Grid item xs={12} sm={4}>
            <TextField
              label="Search (name, email, position)"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              fullWidth
              size="small"
            />
          </Grid>
          <Grid item xs={6} sm={4}>
            <TextField
              select label="Department" value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)} fullWidth size="small"
            >
              <MenuItem value="">All</MenuItem>
              {departments.map((d) => <MenuItem key={d} value={d}>{d}</MenuItem>)}
            </TextField>
          </Grid>
          <Grid item xs={6} sm={4}>
            <TextField
              select label="Status" value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)} fullWidth size="small"
            >
              <MenuItem value="">All</MenuItem>
              {STATUSES.map((s) => <MenuItem key={s} value={s}>{s.replace('_', ' ')}</MenuItem>)}
            </TextField>
          </Grid>
        </Grid>
      </Card>

      {loading ? (
        <Box display="flex" justifyContent="center" p={4}><CircularProgress /></Box>
      ) : items.length === 0 ? (
        <Alert severity="info">No employees match your filters.</Alert>
      ) : (
        <Card>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Name</TableCell>
                  <TableCell>Email</TableCell>
                  <TableCell>Department</TableCell>
                  <TableCell>Position</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Attrition</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {items.map((row) => (
                  <TableRow key={row.id} hover>
                    <TableCell>
                      <Typography variant="body2" fontWeight={600}>
                        {row.first_name} {row.last_name}
                      </Typography>
                    </TableCell>
                    <TableCell>{row.email}</TableCell>
                    <TableCell><Chip size="small" label={row.department} variant="outlined" /></TableCell>
                    <TableCell>{row.position}</TableCell>
                    <TableCell><StatusChip value={row.status} /></TableCell>
                    <TableCell><StatusChip value={row.attrition_risk} /></TableCell>
                    <TableCell align="right">
                      {isManager && (
                        <Tooltip title="Edit">
                          <IconButton size="small" onClick={() => openEdit(row)}>
                            <EditIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      )}
                      {isAdmin && (
                        <Tooltip title="Delete">
                          <IconButton size="small" color="error" onClick={() => setConfirm({ open: true, id: row.id })}>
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

      <Dialog open={dialog.open} onClose={closeDialog} fullWidth maxWidth="sm">
        <DialogTitle>{dialog.mode === 'create' ? 'Add employee' : 'Edit employee'}</DialogTitle>
        <DialogContent>
          {formError && <Alert severity="error" sx={{ mb: 2 }}>{formError}</Alert>}
          <Stack spacing={2} sx={{ mt: 1 }}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField label="First name" value={form.first_name} onChange={onField('first_name')} required fullWidth />
              <TextField label="Last name" value={form.last_name} onChange={onField('last_name')} required fullWidth />
            </Stack>
            <TextField label="Email" type="email" value={form.email} onChange={onField('email')} required fullWidth />
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField label="Department" value={form.department} onChange={onField('department')} required fullWidth />
              <TextField label="Position" value={form.position} onChange={onField('position')} required fullWidth />
            </Stack>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField label="Hire date" type="date" value={form.hire_date} onChange={onField('hire_date')} InputLabelProps={{ shrink: true }} fullWidth />
              <TextField label="Manager ID" value={form.manager_id} onChange={onField('manager_id')} fullWidth helperText="Optional" />
            </Stack>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField select label="Status" value={form.status} onChange={onField('status')} fullWidth>
                {STATUSES.map((s) => <MenuItem key={s} value={s}>{s.replace('_', ' ')}</MenuItem>)}
              </TextField>
              <TextField select label="Attrition risk" value={form.attrition_risk} onChange={onField('attrition_risk')} fullWidth>
                {ATTRITION.map((s) => <MenuItem key={s} value={s}>{s}</MenuItem>)}
              </TextField>
            </Stack>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={closeDialog}>Cancel</Button>
          <Button variant="contained" onClick={save} disabled={saving}>
            {saving ? 'Saving…' : 'Save'}
          </Button>
        </DialogActions>
      </Dialog>

      <ConfirmDialog
        open={confirm.open}
        title="Delete employee?"
        message="This will remove the employee and all of their reviews, plans, and training records."
        onConfirm={remove}
        onClose={() => setConfirm({ open: false, id: null })}
        loading={saving}
      />
    </Box>
  )
}
