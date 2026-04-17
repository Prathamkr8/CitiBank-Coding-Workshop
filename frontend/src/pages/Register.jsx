import { useState } from 'react'
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Grid,
  Link as MuiLink,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'

const DEPARTMENTS = ['Engineering', 'Product', 'Design', 'Sales', 'Marketing', 'HR', 'Finance', 'Operations']

export default function Register() {
  const { register, loading } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState({
    first_name: '',
    last_name: '',
    email: '',
    password: '',
    department: 'Engineering',
    position: '',
    hire_date: new Date().toISOString().slice(0, 10),
  })
  const [error, setError] = useState('')

  const handleChange = (field) => (e) =>
    setForm((prev) => ({ ...prev, [field]: e.target.value }))

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    try {
      await register(form)
      navigate('/', { replace: true })
    } catch (err) {
      setError(err.message || 'Registration failed')
    }
  }

  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        px: 2,
        py: 4,
        background: 'linear-gradient(135deg, #1f3a5f 0%, #0891b2 100%)',
      }}
    >
      <Card sx={{ width: '100%', maxWidth: 560 }}>
        <CardContent sx={{ p: { xs: 3, sm: 4 } }}>
          <Stack spacing={1} alignItems="center" sx={{ mb: 3 }}>
            <Typography variant="h5" color="primary" fontWeight={800}>
              Create your account
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Join ACME Hub as an employee
            </Typography>
          </Stack>

          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

          <form onSubmit={handleSubmit} noValidate>
            <Grid container spacing={2}>
              <Grid item xs={12} sm={6}>
                <TextField label="First name" value={form.first_name} onChange={handleChange('first_name')} required fullWidth />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField label="Last name" value={form.last_name} onChange={handleChange('last_name')} required fullWidth />
              </Grid>
              <Grid item xs={12}>
                <TextField label="Work email" type="email" value={form.email} onChange={handleChange('email')} required fullWidth />
              </Grid>
              <Grid item xs={12}>
                <TextField label="Password" type="password" value={form.password} onChange={handleChange('password')} required fullWidth helperText="Minimum 6 characters" />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField select label="Department" value={form.department} onChange={handleChange('department')} fullWidth>
                  {DEPARTMENTS.map((d) => (
                    <MenuItem key={d} value={d}>{d}</MenuItem>
                  ))}
                </TextField>
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField label="Position" value={form.position} onChange={handleChange('position')} required fullWidth />
              </Grid>
              <Grid item xs={12}>
                <TextField label="Hire date" type="date" value={form.hire_date} onChange={handleChange('hire_date')} fullWidth InputLabelProps={{ shrink: true }} />
              </Grid>
              <Grid item xs={12}>
                <Button type="submit" variant="contained" size="large" fullWidth disabled={loading}>
                  {loading ? 'Creating…' : 'Create account'}
                </Button>
              </Grid>
            </Grid>
          </form>

          <Typography variant="body2" sx={{ mt: 3, textAlign: 'center' }}>
            Already have an account?{' '}
            <MuiLink component={Link} to="/login">Sign in</MuiLink>
          </Typography>
        </CardContent>
      </Card>
    </Box>
  )
}
