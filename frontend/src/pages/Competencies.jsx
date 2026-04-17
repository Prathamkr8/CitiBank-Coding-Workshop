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
  Divider,
  Grid,
  IconButton,
  LinearProgress,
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
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import { useAuth } from '../context/AuthContext.jsx'

const EMPTY = { name: '', category: '', description: '' }

export default function Competencies() {
  const { isManager, isAdmin } = useAuth()
  const [items, setItems] = useState([])
  const [gaps, setGaps] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [dialog, setDialog] = useState({ open: false, mode: 'create', record: null })
  const [form, setForm] = useState(EMPTY)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const [confirm, setConfirm] = useState({ open: false, id: null })

  const load = () => {
    setLoading(true)
    Promise.all([api.get('/competencies'), api.get('/skill-gaps')])
      .then(([c, g]) => {
        setItems(c.data)
        setGaps(g.data)
      })
      .catch((e) => setError(extractError(e)))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    load()
  }, [])

  const openCreate = () => {
    setForm(EMPTY)
    setFormError('')
    setDialog({ open: true, mode: 'create', record: null })
  }

  const openEdit = (record) => {
    setForm({ name: record.name, category: record.category, description: record.description || '' })
    setFormError('')
    setDialog({ open: true, mode: 'edit', record })
  }

  const save = async () => {
    setSaving(true)
    setFormError('')
    try {
      if (dialog.mode === 'create') {
        await api.post('/competencies', form)
      } else {
        await api.put(`/competencies/${dialog.record.id}`, form)
      }
      setDialog({ open: false, mode: 'create', record: null })
      load()
    } catch (e) {
      setFormError(extractError(e, 'Could not save competency'))
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    setSaving(true)
    try {
      await api.delete(`/competencies/${confirm.id}`)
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
        title="Competencies & Skill Gaps"
        subtitle="Manage the skills your organization tracks and see where the biggest gaps are"
        actions={
          isManager && (
            <Button variant="contained" startIcon={<AddIcon />} onClick={openCreate}>
              Add competency
            </Button>
          )
        }
      />

      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>{error}</Alert>}

      {loading ? (
        <Box display="flex" justifyContent="center" p={4}><CircularProgress /></Box>
      ) : (
        <Grid container spacing={2}>
          <Grid item xs={12} md={6}>
            <Card>
              <Box sx={{ p: 2 }}>
                <Typography variant="h6">Competency library</Typography>
                <Typography variant="caption" color="text.secondary">
                  {items.length} competencies defined
                </Typography>
              </Box>
              <Divider />
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Name</TableCell>
                      <TableCell>Category</TableCell>
                      <TableCell align="right">Actions</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {items.map((c) => (
                      <TableRow key={c.id} hover>
                        <TableCell>
                          <Typography variant="body2" fontWeight={600}>{c.name}</Typography>
                          {c.description && (
                            <Typography variant="caption" color="text.secondary">{c.description}</Typography>
                          )}
                        </TableCell>
                        <TableCell><Chip size="small" label={c.category} variant="outlined" /></TableCell>
                        <TableCell align="right">
                          {isManager && (
                            <Tooltip title="Edit"><IconButton size="small" onClick={() => openEdit(c)}><EditIcon fontSize="small" /></IconButton></Tooltip>
                          )}
                          {isAdmin && (
                            <Tooltip title="Delete">
                              <IconButton size="small" color="error" onClick={() => setConfirm({ open: true, id: c.id })}>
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
          </Grid>

          <Grid item xs={12} md={6}>
            <Card>
              <Box sx={{ p: 2 }}>
                <Typography variant="h6">Top skill gaps</Typography>
                <Typography variant="caption" color="text.secondary">
                  Employees where target level exceeds current level
                </Typography>
              </Box>
              <Divider />
              {gaps.length === 0 ? (
                <Box p={3}>
                  <Typography color="text.secondary">No gaps detected yet. Assign competencies to employees to start tracking.</Typography>
                </Box>
              ) : (
                <Stack divider={<Divider />}>
                  {gaps.slice(0, 20).map((g) => {
                    const pct = Math.round((g.current_level / g.target_level) * 100)
                    return (
                      <Box key={g.id} sx={{ p: 2 }}>
                        <Stack direction="row" justifyContent="space-between" alignItems="center">
                          <Box>
                            <Typography variant="body2" fontWeight={600}>
                              {g.first_name} {g.last_name}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">{g.department} • {g.competency}</Typography>
                          </Box>
                          <Stack direction="row" spacing={1}>
                            <Chip size="small" label={`Current ${g.current_level}`} />
                            <Chip size="small" color="primary" label={`Target ${g.target_level}`} />
                          </Stack>
                        </Stack>
                        <LinearProgress variant="determinate" value={pct} sx={{ mt: 1, height: 6, borderRadius: 3 }} />
                      </Box>
                    )
                  })}
                </Stack>
              )}
            </Card>
          </Grid>
        </Grid>
      )}

      <Dialog open={dialog.open} onClose={() => setDialog({ open: false, mode: 'create', record: null })} fullWidth maxWidth="xs">
        <DialogTitle>{dialog.mode === 'create' ? 'Add competency' : 'Edit competency'}</DialogTitle>
        <DialogContent>
          {formError && <Alert severity="error" sx={{ mb: 2 }}>{formError}</Alert>}
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField label="Name" value={form.name} onChange={onField('name')} required fullWidth />
            <TextField select label="Category" value={form.category} onChange={onField('category')} required fullWidth>
              {['Technical', 'Behavioural', 'Management', 'Product', 'Other'].map((c) => (
                <MenuItem key={c} value={c}>{c}</MenuItem>
              ))}
            </TextField>
            <TextField label="Description" multiline minRows={2} value={form.description} onChange={onField('description')} fullWidth />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialog({ open: false, mode: 'create', record: null })}>Cancel</Button>
          <Button variant="contained" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
        </DialogActions>
      </Dialog>

      <ConfirmDialog
        open={confirm.open}
        title="Delete competency?"
        message="All employee assessments for this competency will also be removed."
        onConfirm={remove}
        onClose={() => setConfirm({ open: false, id: null })}
        loading={saving}
      />
    </Box>
  )
}
