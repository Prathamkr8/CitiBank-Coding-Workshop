import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ThemeProvider } from '@mui/material'
import theme from '../theme.js'
import Login from '../pages/Login.jsx'

vi.mock('../context/AuthContext.jsx', () => ({
  useAuth: vi.fn(),
}))

import { useAuth } from '../context/AuthContext.jsx'

function renderLogin() {
  return render(
    <ThemeProvider theme={theme}>
      <MemoryRouter>
        <Login />
      </MemoryRouter>
    </ThemeProvider>
  )
}

describe('Login page', () => {
  beforeEach(() => useAuth.mockReset())

  it('shows a validation message when submitting an empty form', async () => {
    useAuth.mockReturnValue({ login: vi.fn(), loading: false })
    renderLogin()
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }))
    await waitFor(() =>
      expect(screen.getByText(/please enter both email and password/i)).toBeInTheDocument()
    )
  })

  it('calls login() with the entered credentials', async () => {
    const login = vi.fn().mockResolvedValue({})
    useAuth.mockReturnValue({ login, loading: false })
    renderLogin()
    fireEvent.change(screen.getByLabelText('email'), { target: { value: 'a@b.com' } })
    fireEvent.change(screen.getByLabelText('password'), { target: { value: 'pw' } })
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }))
    await waitFor(() => expect(login).toHaveBeenCalledWith('a@b.com', 'pw'))
  })

  it('surfaces server errors', async () => {
    const login = vi.fn().mockRejectedValue(new Error('Invalid email or password'))
    useAuth.mockReturnValue({ login, loading: false })
    renderLogin()
    fireEvent.change(screen.getByLabelText('email'), { target: { value: 'a@b.com' } })
    fireEvent.change(screen.getByLabelText('password'), { target: { value: 'pw' } })
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }))
    await waitFor(() =>
      expect(screen.getByText(/invalid email or password/i)).toBeInTheDocument()
    )
  })
})
