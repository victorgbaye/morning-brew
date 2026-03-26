'use client'

import { createContext, useContext, useEffect, useState, ReactNode } from 'react'
import { api, setAuthToken, usersAPI } from '@/lib/api'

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
  isLoading: boolean
  login: (token: string, user: User) => void
  logout: () => void
  refreshUser: () => Promise<void>
}

const AuthContext = createContext<AuthContextType>({} as AuthContextType)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    restoreSession()
  }, [])

  async function restoreSession() {
    const token = localStorage.getItem('auth_token')
    if (token) {
      setAuthToken(token)
      try {
        const { data } = await usersAPI.me()
        setUser(data)
      } catch {
        localStorage.removeItem('auth_token')
        setAuthToken(null)
      }
    }
    setIsLoading(false)
  }

  function login(token: string, newUser: User) {
    localStorage.setItem('auth_token', token)
    setAuthToken(token)
    setUser(newUser)
  }

  function logout() {
    localStorage.removeItem('auth_token')
    setAuthToken(null)
    setUser(null)
  }

  async function refreshUser() {
    const { data } = await usersAPI.me()
    setUser(data)
  }

  return (
    <AuthContext.Provider value={{ user, isLoading, login, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)
