'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/contexts/AuthContext'
import { authAPI } from '@/lib/api'

export default function SignupPage() {
  const { login } = useAuth()
  const router = useRouter()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleSignup(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const { data } = await authAPI.register(email, password, name)
      login(data.token, data.user)
      router.push('/onboarding')
    } catch (e: any) {
      setError(e?.response?.data?.error ?? 'Sign up failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#0f0f0f] flex items-center justify-center px-4">
      <div className="w-full max-w-md">
        <Link href="/" className="block text-center mb-2">
          <h1 className="text-4xl font-bold text-white hover:text-orange-500 transition-colors">Morning Brew</h1>
        </Link>
        <p className="text-gray-500 text-center mb-10">Start your personalized morning brief</p>

        <form onSubmit={handleSignup} className="space-y-4">
          <input
            type="text" value={name} onChange={(e) => setName(e.target.value)}
            placeholder="Full Name" required
            className="w-full bg-[#1a1a1a] text-white rounded-xl px-4 py-4 text-base border border-[#2a2a2a] outline-none focus:border-orange-500 transition-colors"
          />
          <input
            type="email" value={email} onChange={(e) => setEmail(e.target.value)}
            placeholder="Email" required
            className="w-full bg-[#1a1a1a] text-white rounded-xl px-4 py-4 text-base border border-[#2a2a2a] outline-none focus:border-orange-500 transition-colors"
          />
          <input
            type="password" value={password} onChange={(e) => setPassword(e.target.value)}
            placeholder="Password" required minLength={8}
            className="w-full bg-[#1a1a1a] text-white rounded-xl px-4 py-4 text-base border border-[#2a2a2a] outline-none focus:border-orange-500 transition-colors"
          />

          {error && <p className="text-red-400 text-sm">{error}</p>}

          <button
            type="submit" disabled={loading}
            className="w-full bg-orange-500 hover:bg-orange-600 text-white rounded-xl py-4 font-semibold text-base transition-colors disabled:opacity-50"
          >
            {loading ? 'Creating account...' : 'Create Account'}
          </button>

          <div className="flex items-center gap-3">
            <div className="flex-1 h-px bg-[#2a2a2a]" />
            <span className="text-gray-600 text-xs">or</span>
            <div className="flex-1 h-px bg-[#2a2a2a]" />
          </div>

          <a
            href={authAPI.googleLoginURL()}
            className="block w-full bg-[#1a1a1a] hover:bg-[#242424] text-white rounded-xl py-4 font-medium text-base text-center border border-[#2a2a2a] transition-colors"
          >
            Continue with Google
          </a>
        </form>

        <p className="text-gray-500 text-center mt-8 text-sm">
          Already have an account?{' '}
          <Link href="/auth/login" className="text-orange-500 hover:text-orange-400">Sign in</Link>
        </p>
      </div>
    </div>
  )
}
