'use client'

import { useEffect, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useAuth } from '@/contexts/AuthContext'
import { setAuthToken, usersAPI } from '@/lib/api'

function RootRedirect() {
  const { user, isLoading, login } = useAuth()
  const router = useRouter()
  const searchParams = useSearchParams()

  useEffect(() => {
    const token = searchParams.get('token')

    if (token) {
      // Google OAuth callback — token dropped in URL by backend
      localStorage.setItem('auth_token', token)
      setAuthToken(token)
      Promise.all([usersAPI.me(), import('@/lib/api').then(m => m.interestsAPI.list())])
        .then(([{ data: userData }, { data: interestsData }]) => {
          login(token, userData)
          // New users (no interests yet) go to onboarding
          const hasInterests = Array.isArray(interestsData) && interestsData.length > 0
          router.replace(hasInterests ? '/dashboard' : '/onboarding')
        })
        .catch(() => {
          localStorage.removeItem('auth_token')
          setAuthToken(null)
          router.replace('/auth/login')
        })
      return
    }

    if (!isLoading) {
      router.replace(user ? '/dashboard' : '/auth/login')
    }
  }, [user, isLoading, searchParams])

  return null
}

export default function RootPage() {
  return (
    <Suspense fallback={null}>
      <RootRedirect />
    </Suspense>
  )
}
