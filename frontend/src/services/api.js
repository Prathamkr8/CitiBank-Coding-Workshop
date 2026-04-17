import axios from 'axios'

const RAW_ENDPOINTS =
  import.meta.env.VITE_API_ENDPOINTS || import.meta.env.REACT_APP_API_ENDPOINTS || '{}'

let endpointMap = {}
try {
  endpointMap = JSON.parse(RAW_ENDPOINTS)
} catch {
  endpointMap = {}
}

const SERVICE_NAME = import.meta.env.VITE_API_SERVICE || 'acme'
const PROXY_BASE =
  import.meta.env.VITE_API_URL || import.meta.env.REACT_APP_API_URL || 'http://localhost:3001'

function resolveBase() {
  const direct = endpointMap[SERVICE_NAME]
  if (direct) return direct.replace(/\/$/, '')
  return `${PROXY_BASE.replace(/\/$/, '')}/api/${SERVICE_NAME}`
}

const api = axios.create({
  baseURL: resolveBase(),
  headers: { 'Content-Type': 'application/json' },
  timeout: 60000,
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('acme_token')
  if (token) {
    config.headers = config.headers || {}
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

api.interceptors.response.use(
  (r) => r,
  (error) => {
    if (error.response?.status === 401) {
      const path = window.location.pathname
      if (path !== '/login' && path !== '/register') {
        localStorage.removeItem('acme_token')
        localStorage.removeItem('acme_user')
        window.location.assign('/login')
      }
    }
    return Promise.reject(error)
  }
)

export function extractError(error, fallback = 'Request failed') {
  return (
    error?.response?.data?.message ||
    error?.response?.data?.error ||
    error?.message ||
    fallback
  )
}

export default api
