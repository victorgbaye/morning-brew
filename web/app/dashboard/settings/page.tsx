'use client'

import { useEffect, useState } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { usersAPI } from '@/lib/api'
import { LogOut } from 'lucide-react'

const TIMEZONES = [
  'UTC', 'America/New_York', 'America/Chicago', 'America/Denver',
  'America/Los_Angeles', 'Europe/London', 'Europe/Paris', 'Asia/Tokyo',
  'Asia/Dubai', 'Australia/Sydney', 'Africa/Lagos',
]

export default function SettingsPage() {
  const { user, refreshUser, logout } = useAuth()
  const [deliveryTime, setDeliveryTime] = useState('')
  const [timezone, setTimezone] = useState('')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    if (user) {
      setDeliveryTime(user.delivery_time)
      setTimezone(user.timezone)
    }
  }, [user])

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      await usersAPI.updateSettings({ delivery_time: deliveryTime, timezone })
      await refreshUser()
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="max-w-2xl mx-auto px-4 md:px-8 py-6 md:py-12 pb-20 md:pb-12">
      <h2 className="text-2xl font-bold text-white mb-10">Settings</h2>

      <div className="bg-[#1a1a1a] rounded-2xl p-6 mb-6">
        <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-4">Account</h3>
        <div className="divide-y divide-[#2a2a2a]">
          <div className="flex justify-between py-3">
            <span className="text-gray-500 text-sm">Name</span>
            <span className="text-white text-sm">{user?.name}</span>
          </div>
          <div className="flex justify-between py-3">
            <span className="text-gray-500 text-sm">Email</span>
            <span className="text-white text-sm">{user?.email}</span>
          </div>
        </div>
      </div>

      <form onSubmit={handleSave} className="bg-[#1a1a1a] rounded-2xl p-6 space-y-6">
        <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Morning Delivery</h3>

        <div>
          <label className="block text-sm text-gray-400 mb-2">Delivery Time (24h format)</label>
          <input
            type="time" value={deliveryTime} onChange={(e) => setDeliveryTime(e.target.value)}
            className="bg-[#111] text-white rounded-xl px-4 py-3 text-sm border border-[#2a2a2a] outline-none focus:border-orange-500 transition-colors"
          />
        </div>

        <div>
          <label className="block text-sm text-gray-400 mb-3">Timezone</label>
          <div className="flex flex-wrap gap-2">
            {TIMEZONES.map((tz) => (
              <button
                key={tz} type="button"
                onClick={() => setTimezone(tz)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
                  timezone === tz ? 'bg-orange-500 text-white' : 'bg-[#111] text-gray-500 hover:text-white border border-[#2a2a2a]'
                }`}
              >
                {tz}
              </button>
            ))}
          </div>
        </div>

        <button
          type="submit" disabled={saving}
          className="bg-orange-500 hover:bg-orange-600 text-white rounded-xl px-6 py-3 text-sm font-semibold transition-colors disabled:opacity-50"
        >
          {saved ? 'Saved!' : saving ? 'Saving...' : 'Save Changes'}
        </button>
      </form>

      {/* Sign out — visible on mobile only (desktop has sidebar sign out) */}
      <button
        onClick={logout}
        className="md:hidden mt-6 w-full flex items-center justify-center gap-2 px-6 py-3 rounded-2xl border border-[#2a2a2a] text-sm font-medium text-gray-500 hover:text-red-400 hover:border-red-400/30 transition-colors"
      >
        <LogOut size={16} />
        Sign out
      </button>
    </div>
  )
}
