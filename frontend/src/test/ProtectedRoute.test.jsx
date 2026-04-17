import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import ProtectedRoute from '../components/ProtectedRoute.jsx'

// Minimal auth mock — the route logic only inspects `isAuthenticated` and `user.role`.
vi.mock('../context/AuthContext.jsx', () => ({
  useAuth: vi.fn(),
}))

import { useAuth } from '../context/AuthContext.jsx'

function renderAt(initialPath, roles) {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route path="/login" element={<div>login-page</div>} />
        <Route
          path="/secret"
          element={
            <ProtectedRoute roles={roles}>
              <div>secret-content</div>
            </ProtectedRoute>
          }
        />
        <Route path="/" element={<div>home</div>} />
      </Routes>
    </MemoryRouter>
  )
}

describe('ProtectedRoute', () => {
  beforeEach(() => useAuth.mockReset())

  it('redirects anonymous users to /login', () => {
    useAuth.mockReturnValue({ isAuthenticated: false, user: null })
    renderAt('/secret')
    expect(screen.getByText('login-page')).toBeInTheDocument()
  })

  it('renders children for authenticated users with no role restriction', () => {
    useAuth.mockReturnValue({ isAuthenticated: true, user: { role: 'employee' } })
    renderAt('/secret')
    expect(screen.getByText('secret-content')).toBeInTheDocument()
  })

  it('blocks authenticated users without an allowed role', () => {
    useAuth.mockReturnValue({ isAuthenticated: true, user: { role: 'employee' } })
    renderAt('/secret', ['admin'])
    expect(screen.getByText('home')).toBeInTheDocument()
  })
})
