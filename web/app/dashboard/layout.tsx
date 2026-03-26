'use client'

import { useEffect } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import Link from 'next/link'
import { useAuth } from '@/contexts/AuthContext'
import { Headphones, Newspaper, Bookmark, Settings, LogOut, History, Compass } from 'lucide-react'

const navItems = [
  { href: '/dashboard',           label: 'Today',     icon: Headphones },
  { href: '/dashboard/explore',   label: 'Explore',   icon: Compass },
  { href: '/dashboard/history',   label: 'History',   icon: History },
  { href: '/dashboard/news',      label: 'News',      icon: Newspaper },
  { href: '/dashboard/interests', label: 'Interests', icon: Bookmark },
  { href: '/dashboard/settings',  label: 'Settings',  icon: Settings },
]

// Bottom nav shows 5 items (drop History on mobile to keep it clean)
const mobileNavItems = navItems.filter(n => n.label !== 'History')

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, isLoading, logout } = useAuth()
  const router = useRouter()
  const pathname = usePathname()

  useEffect(() => {
    if (!isLoading && !user) router.push('/auth/login')
  }, [user, isLoading])

  if (isLoading || !user) return null

  return (
    <div className="flex h-screen bg-[#0f0f0f]">

      {/* ── Desktop Sidebar (md+) ── */}
      <aside className="hidden md:flex w-64 border-r border-[#1a1a1a] flex-col py-8 px-4 shrink-0">
        <Link href="/dashboard" className="px-4 mb-10 block group">
          <h1 className="text-xl font-bold text-white group-hover:text-orange-500 transition-colors">
            Morning Brew
          </h1>
          <p className="text-xs text-gray-600 mt-1">{user.name}</p>
        </Link>

        <nav className="flex-1 space-y-1">
          {navItems.map(({ href, label, icon: Icon }) => {
            const active = pathname === href
            return (
              <Link
                key={href} href={href}
                className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-colors ${
                  active
                    ? 'bg-orange-500/10 text-orange-500'
                    : 'text-gray-500 hover:text-white hover:bg-[#1a1a1a]'
                }`}
              >
                <Icon size={18} />
                {label}
              </Link>
            )
          })}
        </nav>

        <button
          onClick={logout}
          className="flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium text-gray-600 hover:text-red-400 hover:bg-[#1a1a1a] transition-colors"
        >
          <LogOut size={18} />
          Sign out
        </button>
      </aside>

      {/* ── Right column: top bar + scrollable content + bottom nav ── */}
      <div className="flex-1 flex flex-col overflow-hidden">

        {/* Mobile top bar */}
        <div className="md:hidden flex items-center justify-between px-4 pt-4 pb-2 shrink-0 bg-[#0f0f0f]">
          <Link href="/dashboard">
            <h1 className="text-lg font-bold text-white">Morning Brew</h1>
          </Link>
          <span className="text-xs text-gray-600">{user.name?.split(' ')[0]}</span>
        </div>

        {/* Scrollable main content */}
        <main className="flex-1 overflow-y-auto md:overflow-y-auto">
          {children}
        </main>

        {/* ── Mobile Bottom Nav — lives in the flex column, always visible ── */}
        <nav className="md:hidden h-16 bg-[#111] border-t border-[#1f1f1f] flex items-center shrink-0">
          {mobileNavItems.map(({ href, label, icon: Icon }) => {
            const active = pathname === href
            return (
              <Link
                key={href} href={href}
                className={`flex-1 flex flex-col items-center gap-1 py-2.5 transition-colors ${
                  active ? 'text-orange-500' : 'text-gray-600'
                }`}
              >
                <Icon size={20} strokeWidth={active ? 2.5 : 1.8} />
                <span className="text-[10px] font-medium">{label}</span>
              </Link>
            )
          })}
        </nav>

      </div>
    </div>
  )
}
