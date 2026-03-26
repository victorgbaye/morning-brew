import React, { createContext, useContext, useEffect, useState } from 'react'
import * as SecureStore from 'expo-secure-store'
import { api } from '@/services/api'

type User = {
  id: string
  email: string
  name: string
  avatar_url?: string
  delivery_time: string
  timezone: string
}

type AuthContextType = {
  user: User | null
  token: string | null
  isLoading: boolean
  login: (token: string, user: User) => Promise<void>
  logout: () => Promise<void>
  refreshUser: () => Promise<void>
}

const AuthContext = createContext<AuthContextType>({} as AuthContextType)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [token, setToken] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    restoreSession()
  }, [])

  async function restoreSession() {
    try {
      const stored = await SecureStore.getItemAsync('auth_token')
      if (stored) {
        setToken(stored)
        api.defaults.headers.common['Authorization'] = `Bearer ${stored}`
        const { data } = await api.get('/me')
        setUser(data)
      }
    } catch {
      await SecureStore.deleteItemAsync('auth_token')
    } finally {
      setIsLoading(false)
    }
  }

  async function login(newToken: string, newUser: User) {
    await SecureStore.setItemAsync('auth_token', newToken)
    api.defaults.headers.common['Authorization'] = `Bearer ${newToken}`
    setToken(newToken)
    setUser(newUser)
  }

  async function logout() {
    await SecureStore.deleteItemAsync('auth_token')
    delete api.defaults.headers.common['Authorization']
    setToken(null)
    setUser(null)
  }

  async function refreshUser() {
    const { data } = await api.get('/me')
    setUser(data)
  }

  return (
    <AuthContext.Provider value={{ user, token, isLoading, login, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)
