import { useEffect, useState } from 'react'
import {
  Alert,
  Box,
  Card,
  CardContent,
  CircularProgress,
  Grid,
  LinearProgress,
  Paper,
  Stack,
  Typography,
} from '@mui/material'
import PeopleIcon from '@mui/icons-material/People'
import StarIcon from '@mui/icons-material/Star'
import TrendingUpIcon from '@mui/icons-material/TrendingUp'
import SchoolIcon from '@mui/icons-material/School'
import FlagIcon from '@mui/icons-material/Flag'
import WarningAmberIcon from '@mui/icons-material/WarningAmber'
import {
  Bar,
  BarChart,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import api, { extractError } from '../services/api.js'
import PageHeader from '../components/PageHeader.jsx'

function KpiCard({ icon, label, value, tone = 'primary', suffix }) {
  return (
    <Card sx={{ height: '100%' }}>
      <CardContent>
        <Stack direction="row" spacing={2} alignItems="center">
          <Box
            sx={{
              width: 48,
              height: 48,
              borderRadius: 2,
              bgcolor: `${tone}.main`,
              color: `${tone}.contrastText`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {icon}
          </Box>
          <Box>
            <Typography variant="caption" color="text.secondary" textTransform="uppercase" fontWeight={600}>
              {label}
            </Typography>
            <Typography variant="h4">
              {value}
              {suffix ? <Typography component="span" variant="body1" color="text.secondary">{suffix}</Typography> : null}
            </Typography>
          </Box>
        </Stack>
      </CardContent>
    </Card>
  )
}

const ATTRITION_COLORS = { low: '#16a34a', medium: '#f59e0b', high: '#dc2626' }

export default function Dashboard() {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let alive = true
    api
      .get('/dashboard')
      .then((r) => {
        if (alive) setData(r.data)
      })
      .catch((e) => alive && setError(extractError(e, 'Could not load dashboard')))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [])

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight={300}>
        <CircularProgress />
      </Box>
    )
  }

  if (error) return <Alert severity="error">{error}</Alert>
  if (!data) return null

  const attritionData = Object.entries(data.attrition_breakdown || {}).map(([risk, value]) => ({
    name: risk,
    value,
  }))
  const ratingData = (data.rating_distribution || []).map((r) => ({ rating: `${r.rating} ★`, count: r.n }))
  const deptData = data.department_headcount || []

  return (
    <Box>
      <PageHeader
        title="Performance Overview"
        subtitle="Key metrics across your team and the organization"
      />

      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid item xs={12} sm={6} md={3}>
          <KpiCard icon={<PeopleIcon />} label="Headcount" value={data.total_employees} tone="primary" />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <KpiCard icon={<StarIcon />} label="Avg Rating" value={data.average_rating} suffix=" / 5" tone="secondary" />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <KpiCard icon={<TrendingUpIcon />} label="High Potentials" value={data.high_potential} tone="success" />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <KpiCard icon={<SchoolIcon />} label="Trainings Done" value={data.training_completed} tone="warning" />
        </Grid>
      </Grid>

      <Grid container spacing={2}>
        <Grid item xs={12} md={8}>
          <Card sx={{ p: 2, height: 360 }}>
            <Typography variant="h6" gutterBottom>Rating distribution</Typography>
            {ratingData.length === 0 ? (
              <Box display="flex" alignItems="center" justifyContent="center" height={260}>
                <Typography color="text.secondary">No reviews yet</Typography>
              </Box>
            ) : (
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={ratingData}>
                  <XAxis dataKey="rating" />
                  <YAxis allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#1f3a5f" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </Card>
        </Grid>
        <Grid item xs={12} md={4}>
          <Card sx={{ p: 2, height: 360 }}>
            <Typography variant="h6" gutterBottom>
              <WarningAmberIcon fontSize="small" sx={{ verticalAlign: 'middle', mr: 0.5 }} />
              Attrition risk
            </Typography>
            {attritionData.length === 0 ? (
              <Box display="flex" alignItems="center" justifyContent="center" height={260}>
                <Typography color="text.secondary">No data</Typography>
              </Box>
            ) : (
              <ResponsiveContainer width="100%" height={280}>
                <PieChart>
                  <Pie data={attritionData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={90} label>
                    {attritionData.map((entry) => (
                      <Cell key={entry.name} fill={ATTRITION_COLORS[entry.name] || '#94a3b8'} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            )}
          </Card>
        </Grid>
        <Grid item xs={12} md={6}>
          <Card sx={{ p: 2 }}>
            <Typography variant="h6" gutterBottom>Headcount by department</Typography>
            {deptData.length === 0 ? (
              <Typography color="text.secondary">No employees yet</Typography>
            ) : (
              <Stack spacing={1.5} sx={{ mt: 1 }}>
                {deptData.map((d) => {
                  const max = Math.max(...deptData.map((x) => x.headcount))
                  const pct = max ? Math.round((d.headcount / max) * 100) : 0
                  return (
                    <Box key={d.department}>
                      <Stack direction="row" justifyContent="space-between">
                        <Typography variant="body2">{d.department}</Typography>
                        <Typography variant="body2" fontWeight={600}>{d.headcount}</Typography>
                      </Stack>
                      <LinearProgress variant="determinate" value={pct} sx={{ height: 8, borderRadius: 4 }} />
                    </Box>
                  )
                })}
              </Stack>
            )}
          </Card>
        </Grid>
        <Grid item xs={12} md={6}>
          <Paper sx={{ p: 3, height: '100%' }}>
            <Stack spacing={2}>
              <Stack direction="row" spacing={2} alignItems="center">
                <FlagIcon color="primary" />
                <Box>
                  <Typography variant="caption" color="text.secondary" textTransform="uppercase">
                    Open development plans
                  </Typography>
                  <Typography variant="h4">{data.open_plans}</Typography>
                </Box>
              </Stack>
              <Stack direction="row" spacing={2} alignItems="center">
                <StarIcon color="secondary" />
                <Box>
                  <Typography variant="caption" color="text.secondary" textTransform="uppercase">
                    Reviews on file
                  </Typography>
                  <Typography variant="h4">{data.review_count}</Typography>
                </Box>
              </Stack>
            </Stack>
          </Paper>
        </Grid>
      </Grid>
    </Box>
  )
}
