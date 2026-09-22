import { createContext, useContext, useEffect, useState, useCallback } from 'react'
import toast from 'react-hot-toast'
import api, { getApiError, setToken, clearToken, getToken } from '../api/client'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [googleEnabled, setGoogleEnabled] = useState(false)

  // Does this backend have Google Sign-In configured?
  useEffect(() => {
    api
      .get('/auth/providers')
      .then((res) => setGoogleEnabled(!!res.data?.google))
      .catch(() => setGoogleEnabled(false))
  }, [])

  const refreshUser = useCallback(async () => {
    try {
      const res = await api.get('/auth/me')
      setUser(res.data)
      return res.data
    } catch {
      clearToken()
      setUser(null)
      return null
    }
  }, [])

  useEffect(() => {
    const token = getToken()
    if (!token) {
      setLoading(false)
      return
    }
    refreshUser().finally(() => setLoading(false))
  }, [refreshUser])

  // ------------------------------------------------------------------
  // Email + password
  // ------------------------------------------------------------------
  const login = async (email, password) => {
    const cleanEmail = email.trim().toLowerCase()
    try {
      const res = await api.post('/auth/login', { email: cleanEmail, password })
      if (res.data.access_token) setToken(res.data.access_token)
      const currentUser = res.data.user || (await refreshUser())
      setUser(currentUser)
      toast.success(`Welcome back, ${currentUser?.name || 'User'}!`)
      return currentUser
    } catch (err) {
      throw new Error(getApiError(err, 'Could not log in'))
    }
  }

  const register = async (payload) => {
    try {
      const res = await api.post('/auth/register', payload)
      if (res.data.access_token) {
        setToken(res.data.access_token)
        setUser(res.data.user)
      }
      toast.success('Account created — tell us how you will use Enroute.')
      return res.data.user
    } catch (err) {
      throw new Error(getApiError(err, 'Could not create account'))
    }
  }

  // ------------------------------------------------------------------
  // Mobile + OTP
  // ------------------------------------------------------------------
  const requestOtp = async (phone) => {
    try {
      const res = await api.post('/auth/otp/request', { phone })
      if (res.data.dev_code) {
        toast(`DEV MODE code: ${res.data.dev_code}`, { icon: '🧪', duration: 12000 })
      }
      return res.data
    } catch (err) {
      throw new Error(getApiError(err, 'Could not send the code'))
    }
  }

  const verifyOtp = async (phone, code) => {
    try {
      const res = await api.post('/auth/otp/verify', { phone, code })
      if (res.data.access_token) setToken(res.data.access_token)
      const currentUser = res.data.user || (await refreshUser())
      setUser(currentUser)
      toast.success(`Welcome, ${currentUser?.name || 'User'}!`)
      return currentUser
    } catch (err) {
      throw new Error(getApiError(err, 'Could not verify the code'))
    }
  }

  // ------------------------------------------------------------------
  // Google Sign-In
  // ------------------------------------------------------------------
  const googleLogin = async (idToken) => {
    try {
      const res = await api.post('/auth/google', { id_token: idToken })
      if (res.data.access_token) setToken(res.data.access_token)
      const currentUser = res.data.user || (await refreshUser())
      setUser(currentUser)
      return currentUser
    } catch (err) {
      throw new Error(getApiError(err, 'Google sign-in failed'))
    }
  }

  // ------------------------------------------------------------------
  // Post-auth role selection ("How will you use Enroute?")
  // ------------------------------------------------------------------
  const completeRoleSetup = async (role, extras = {}) => {
    try {
      const res = await api.post('/auth/role-setup', { role, ...extras })
      if (res.data.access_token) setToken(res.data.access_token)
      const currentUser = res.data.user || (await refreshUser())
      setUser(currentUser)
      if (role === 'DRIVER') {
        toast('Driver account submitted for Enroute operations review.', { icon: '⏳' })
      } else {
        toast.success('You are all set — happy shipping!')
      }
      return currentUser
    } catch (err) {
      throw new Error(getApiError(err, 'Could not complete role setup'))
    }
  }

  const updateProfile = async (payload) => {
    try {
      const res = await api.put('/auth/profile', payload)
      setUser(res.data)
      toast.success('Profile updated successfully!')
      return res.data
    } catch (err) {
      throw new Error(getApiError(err, 'Could not update profile'))
    }
  }

  const logout = () => {
    clearToken()
    setUser(null)
    toast.success('Logged out')
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        googleEnabled,
        login,
        register,
        requestOtp,
        verifyOtp,
        googleLogin,
        completeRoleSetup,
        updateProfile,
        refreshUser,
        logout,
        isAuthenticated: !!user,
        isDriver: user?.role === 'DRIVER',
        isCustomer: user?.role === 'CUSTOMER',
        isAdmin: user?.role === 'ADMIN',
        needsRoleSetup:
          !!user && !user.role_setup_completed && user.role !== 'ADMIN',
        accountStatus: user?.account_status || null,
        isSuspended:
          user?.account_status === 'SUSPENDED' || user?.account_status === 'DISABLED',
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
