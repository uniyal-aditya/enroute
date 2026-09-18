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
      toast.success('Account created successfully!')
      return res.data.user
    } catch (err) {
      throw new Error(getApiError(err, 'Could not create account'))
    }
  }

  const googleLogin = async (idToken, { role = 'CUSTOMER', phone = '', truckType = '', truckCapacity = '' } = {}) => {
    try {
      const res = await api.post('/auth/google', {
        id_token: idToken,
        role,
        phone: phone || undefined,
        truck_type: truckType || undefined,
        truck_capacity: truckCapacity || undefined,
      })
      if (res.data.access_token) setToken(res.data.access_token)
      const currentUser = res.data.user || (await refreshUser())
      setUser(currentUser)
      return currentUser
    } catch (err) {
      throw new Error(getApiError(err, 'Google sign-in failed'))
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
        googleLogin,
        updateProfile,
        refreshUser,
        logout,
        isAuthenticated: !!user,
        isDriver: user?.role === 'DRIVER',
        isCustomer: user?.role === 'CUSTOMER',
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
