import axios from 'axios'

const TOKEN_KEY = 'enroute_token'

// ---------------------------------------------------------------------------
// Base URL resolution
// ---------------------------------------------------------------------------
const getBaseUrl = () => {
  const envUrl = import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE
  if (envUrl) {
    const cleanUrl = envUrl.replace(/\/+$/, '')
    return cleanUrl.endsWith('/api') ? cleanUrl : `${cleanUrl}/api`
  }
  if (import.meta.env.PROD) {
    console.error(
      '[Enroute] VITE_API_BASE is not set. ' +
        'API requests will fail in production. ' +
        'Set VITE_API_BASE=https://<railway-domain> in your Vercel environment variables.'
    )
  }
  return '/api'
}

const api = axios.create({
  baseURL: getBaseUrl(),
  headers: { 'Content-Type': 'application/json' },
})

// ---------------------------------------------------------------------------
// Request interceptor — attach the JWT
// ---------------------------------------------------------------------------
api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY)
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  } else {
    delete config.headers.Authorization
  }
  return config
})

// ---------------------------------------------------------------------------
// Response interceptor — on 401 (except the login call itself), drop the
// stale token so the guards send the user to /auth on next navigation.
// ---------------------------------------------------------------------------
api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      const url = err.config?.url || ''
      const isAuthCall = url.includes('/auth/login') || url.includes('/auth/google') || url.includes('/auth/register')
      if (!isAuthCall) {
        localStorage.removeItem(TOKEN_KEY)
        delete api.defaults.headers.common.Authorization
      }
    }
    return Promise.reject(err)
  }
)

// ---------------------------------------------------------------------------
// Token helpers
// ---------------------------------------------------------------------------
export const getToken = () => localStorage.getItem(TOKEN_KEY)

export const setToken = (token) => {
  localStorage.setItem(TOKEN_KEY, token)
  api.defaults.headers.common.Authorization = `Bearer ${token}`
}

export const clearToken = () => {
  localStorage.removeItem(TOKEN_KEY)
  delete api.defaults.headers.common.Authorization
}

// ---------------------------------------------------------------------------
// Error message extractor
// ---------------------------------------------------------------------------
export const getApiError = (err, fallback = 'Something went wrong. Please check your connection.') => {
  if (err.code === 'ERR_NETWORK' || !err.response) {
    return 'Unable to connect to Enroute services. Please verify the backend is running.'
  }
  const detail = err?.response?.data?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail) && detail.length > 0) {
    const d = detail[0]
    const field = (d.loc || []).slice(1).join('.')
    return field ? `${field}: ${d.msg}` : d.msg
  }
  return err?.message || fallback
}

export default api
