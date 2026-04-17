import { createContext, useContext, useEffect, useMemo, useState, useCallback } from 'react'
import api, { extractError } from '../services/api.js'

const AuthContext = createContext(null)

function readStoredUser() {
  try {
    const raw = localStorage.getItem('acme_user')
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(readStoredUser())
  const [token, setToken] = useState(localStorage.getItem('acme_token'))
  const [loading, setLoading] = useState(false)

  const login = useCallback(async (email, password) => {
    setLoading(true)
    try {
      const { data } = await api.post('/auth/login', { email, password })
      localStorage.setItem('acme_token', data.token)
      localStorage.setItem('acme_user', JSON.stringify(data.user))
      setToken(data.token)
      setUser(data.user)
      return data.user
    } catch (error) {
      throw new Error(extractError(error, 'Login failed'))
    } finally {
      setLoading(false)
    }
  }, [])

  const register = useCallback(async (payload) => {
    setLoading(true)
    try {
      const { data } = await api.post('/auth/register', payload)
      localStorage.setItem('acme_token', data.token)
      localStorage.setItem('acme_user', JSON.stringify(data.user))
      setToken(data.token)
      setUser(data.user)
      return data.user
    } catch (error) {
      throw new Error(extractError(error, 'Registration failed'))
    } finally {
      setLoading(false)
    }
  }, [])

  const logout = useCallback(() => {
    localStorage.removeItem('acme_token')
    localStorage.removeItem('acme_user')
    setToken(null)
    setUser(null)
  }, [])

  useEffect(() => {
    if (!token) return
    let cancelled = false
    api
      .get('/auth/me')
      .then(({ data }) => {
        if (cancelled) return
        const merged = { ...(user || {}), ...data }
        setUser(merged)
        localStorage.setItem('acme_user', JSON.stringify(merged))
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  const value = useMemo(
    () => ({
      user,
      token,
      loading,
      isAuthenticated: Boolean(token),
      isAdmin: user?.role === 'admin',
      isManager: user?.role === 'manager' || user?.role === 'admin',
      login,
      register,
      logout,
    }),
    [user, token, loading, login, register, logout]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
