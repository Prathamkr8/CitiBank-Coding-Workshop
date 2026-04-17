import { useEffect, useState } from 'react'
import {
  Alert,
  Avatar,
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
  LinearProgress,
  MenuItem,
  Rating,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material'
import AddIcon from '@mui/icons-material/Add'
import api, { extractError } from '../services/api.js'
import PageHeader from '../components/PageHeader.jsx'
import StatusChip from '../components/StatusChip.jsx'
import { useAuth } from '../context/AuthContext.jsx'

export default function Profile() {
  const { user } = useAuth()
  const employeeId = user?.employee_id
  const [myCompetencies, setMyCompetencies] = useState([])
  const [allCompetencies, setAllCompetencies] = useState([])
  const [reviews, setReviews] = useState([])
  const [plans, setPlans] = useState([])
  const [trainings, setTrainings] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [dialog, setDialog] = useState(false)
  const [form, setForm] = useState({ competency_id: '', current_level: 3, target_level: 4 })
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')

  const load = () => {
    if (!employeeId) {
      setLoading(false)
      return
    }
    setLoading(true)
    Promise.all([
      api.get(`/employees/${employeeId}/competencies`),
      api.get('/competencies'),
      api.get('/reviews', { params: { employee_id: employeeId } }),
      api.get('/development-plans', { params: { employee_id: employeeId } }),
      api.get('/training', { params: { employee_id: employeeId } }),
    ])
      .then(([c, ac, r, p, t]) => {
        setMyCompetencies(c.data)
        setAllCompetencies(ac.data)
        setReviews(r.data)
        setPlans(p.data)
        setTrainings(t.data)
      })
      .catch((e) => setError(extractError(e)))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [employeeId])

  const saveCompetency = async () => {
    setSaving(true)
    setFormError('')
    try {
      await api.post(`/employees/${employeeId}/competencies`, form)
      setDialog(false)
      setForm({ competency_id: '', current_level: 3, target_level: 4 })
      load()
    } catch (e) {
      setFormError(extractError(e, 'Could not save'))
    } finally {
      setSaving(false)
    }
  }

  if (!employeeId) {
    return (
      <Alert severity="info">
        Your account isn't linked to an employee record. Ask an admin to link you in order to see personal data.
      </Alert>
    )
  }

  if (loading) return <Box display="flex" justifyContent="center" p={4}><CircularProgress /></Box>

  const name = `${user?.first_name || ''} ${user?.last_name || ''}`.trim() || user?.email

  return (
    <Box>
      <PageHeader title="My profile" subtitle="Your reviews, goals, competencies, and learning history" />

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      <Grid container spacing={2}>
        <Grid item xs={12} md={4}>
          <Card sx={{ p: 3 }}>
            <Stack alignItems="center" spacing={1}>
              <Avatar sx={{ width: 72, height: 72, bgcolor: 'primary.main', fontSize: 28 }}>
                {(name[0] || '?').toUpperCase()}
              </Avatar>
              <Typography variant="h6">{name}</Typography>
              <Typography variant="body2" color="text.secondary">{user?.email}</Typography>
              <Chip size="small" color="primary" label={user?.role} />
            </Stack>
            <Divider sx={{ my: 2 }} />
            <Stack spacing={1}>
              <Row label="Department" value={user?.department || '—'} />
              <Row label="Position" value={user?.position || '—'} />
              <Row label="Hire date" value={user?.hire_date || '—'} />
              <Row label="Status" value={<StatusChip value={user?.status} />} />
            </Stack>
          </Card>
        </Grid>

        <Grid item xs={12} md={8}>
          <Card sx={{ p: 2 }}>
            <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
              <Typography variant="h6">My competencies</Typography>
              <Button size="small" startIcon={<AddIcon />} onClick={() => setDialog(true)}>Assess</Button>
            </Stack>
            {myCompetencies.length === 0 ? (
              <Typography color="text.secondary" variant="body2">No competencies assessed yet.</Typography>
            ) : (
              <Stack spacing={1.5}>
                {myCompetencies.map((c) => {
                  const pct = Math.round((c.current_level / c.target_level) * 100)
                  return (
                    <Box key={c.id}>
                      <Stack direction="row" justifyContent="space-between">
                        <Typography variant="body2" fontWeight={600}>{c.name}</Typography>
                        <Typography variant="caption" color="text.secondary">
                          Current {c.current_level} / Target {c.target_level}
                        </Typography>
                      </Stack>
                      <LinearProgress variant="determinate" value={pct} sx={{ mt: 0.5, height: 6, borderRadius: 3 }} />
                    </Box>
                  )
                })}
              </Stack>
            )}
          </Card>

          <Card sx={{ p: 2, mt: 2 }}>
            <Typography variant="h6" gutterBottom>Recent performance reviews</Typography>
            {reviews.length === 0 ? (
              <Typography color="text.secondary" variant="body2">No reviews yet.</Typography>
            ) : (
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Period</TableCell>
                      <TableCell>Rating</TableCell>
                      <TableCell>Promotion</TableCell>
                      <TableCell>Status</TableCell>
                      <TableCell>Date</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {reviews.map((r) => (
                      <TableRow key={r.id}>
                        <TableCell>{r.review_period}</TableCell>
                        <TableCell><Rating readOnly size="small" value={r.overall_rating} /></TableCell>
                        <TableCell>{r.promotion_ready ? 'Ready' : '—'}</TableCell>
                        <TableCell><StatusChip value={r.status} /></TableCell>
                        <TableCell>{r.review_date}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </Card>

          <Grid container spacing={2} sx={{ mt: 0 }}>
            <Grid item xs={12} md={6}>
              <Card sx={{ p: 2 }}>
                <Typography variant="h6" gutterBottom>My development plans</Typography>
                {plans.length === 0 ? <Typography color="text.secondary" variant="body2">No plans yet.</Typography> : (
                  <Stack spacing={1.5}>
                    {plans.map((p) => (
                      <Box key={p.id}>
                        <Stack direction="row" justifyContent="space-between">
                          <Typography variant="body2" fontWeight={600}>{p.title}</Typography>
                          <StatusChip value={p.status} />
                        </Stack>
                        <LinearProgress variant="determinate" value={p.progress} sx={{ mt: 0.5, height: 6, borderRadius: 3 }} />
                        <Typography variant="caption" color="text.secondary">
                          {p.target_date ? `Target ${p.target_date}` : 'No deadline'} • {p.progress}%
                        </Typography>
                      </Box>
                    ))}
                  </Stack>
                )}
              </Card>
            </Grid>
            <Grid item xs={12} md={6}>
              <Card sx={{ p: 2 }}>
                <Typography variant="h6" gutterBottom>My training</Typography>
                {trainings.length === 0 ? <Typography color="text.secondary" variant="body2">No trainings recorded.</Typography> : (
                  <Stack spacing={1}>
                    {trainings.map((t) => (
                      <Stack key={t.id} direction="row" justifyContent="space-between" alignItems="center">
                        <Box>
                          <Typography variant="body2" fontWeight={600}>{t.training_name}</Typography>
                          <Typography variant="caption" color="text.secondary">
                            {t.provider || 'Provider —'} • {t.category || 'General'}
                          </Typography>
                        </Box>
                        <StatusChip value={t.status} />
                      </Stack>
                    ))}
                  </Stack>
                )}
              </Card>
            </Grid>
          </Grid>
        </Grid>
      </Grid>

      <Dialog open={dialog} onClose={() => setDialog(false)} fullWidth maxWidth="xs">
        <DialogTitle>Self-assess competency</DialogTitle>
        <DialogContent>
          {formError && <Alert severity="error" sx={{ mb: 2 }}>{formError}</Alert>}
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField select label="Competency" value={form.competency_id} onChange={(e) => setForm((p) => ({ ...p, competency_id: e.target.value }))} required fullWidth>
              {allCompetencies.map((c) => (
                <MenuItem key={c.id} value={c.id}>{c.name} — {c.category}</MenuItem>
              ))}
            </TextField>
            <TextField type="number" inputProps={{ min: 1, max: 5 }} label="Current level (1-5)" value={form.current_level} onChange={(e) => setForm((p) => ({ ...p, current_level: Number(e.target.value) }))} fullWidth />
            <TextField type="number" inputProps={{ min: 1, max: 5 }} label="Target level (1-5)" value={form.target_level} onChange={(e) => setForm((p) => ({ ...p, target_level: Number(e.target.value) }))} fullWidth />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialog(false)}>Cancel</Button>
          <Button variant="contained" onClick={saveCompetency} disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}

function Row({ label, value }) {
  return (
    <Stack direction="row" justifyContent="space-between">
      <Typography variant="caption" color="text.secondary" textTransform="uppercase">{label}</Typography>
      <Typography variant="body2">{value}</Typography>
    </Stack>
  )
}
