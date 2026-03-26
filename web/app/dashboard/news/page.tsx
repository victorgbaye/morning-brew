'use client'

import { useEffect, useState } from 'react'
import { podcastsAPI } from '@/lib/api'
import { ExternalLink, ChevronDown, Cpu, BarChart2, Landmark, Microscope, Trophy, Film, Heart, TrendingUp, Palette, MapPin, Globe, Newspaper } from 'lucide-react'
import Link from 'next/link'
import { type LucideIcon } from 'lucide-react'

type Article = {
  id: string
  interest_name?: string
  interest_type?: string
  title: string
  url: string
  source?: string
  snippet?: string
  published_at?: string
}

type Category = {
  key: string        // the grouping key (interest_type or interest_name)
  label: string      // display name
  Icon: LucideIcon
  articles: Article[]
}

const TYPE_META: Record<string, { label: string; Icon: LucideIcon }> = {
  technology:    { label: 'Technology',    Icon: Cpu },
  business:      { label: 'Business',      Icon: BarChart2 },
  politics:      { label: 'Politics',      Icon: Landmark },
  science:       { label: 'Science',       Icon: Microscope },
  sports:        { label: 'Sports',        Icon: Trophy },
  entertainment: { label: 'Entertainment', Icon: Film },
  health:        { label: 'Health',        Icon: Heart },
  finance:       { label: 'Finance',       Icon: TrendingUp },
  culture:       { label: 'Culture',       Icon: Palette },
  location:      { label: 'World',         Icon: MapPin },
  topic:         { label: 'World News',    Icon: Globe },
}

function categoryKey(a: Article): string {
  return a.interest_type ?? 'general'
}

function categoryLabel(type: string, name?: string): string {
  if (TYPE_META[type]) return TYPE_META[type].label
  return name ?? 'General'
}

function categoryIcon(type: string): LucideIcon {
  return TYPE_META[type]?.Icon ?? Newspaper
}

function groupByCategory(articles: Article[]): Category[] {
  const map = new Map<string, Article[]>()
  for (const a of articles) {
    const key = categoryKey(a)
    if (!map.has(key)) map.set(key, [])
    map.get(key)!.push(a)
  }
  return Array.from(map.entries()).map(([key, arts]) => ({
    key,
    label: categoryLabel(key, arts[0]?.interest_name ?? undefined),
    Icon: categoryIcon(key),
    articles: arts,
  }))
}

function formatDate(dateStr?: string): string {
  if (!dateStr) return ''
  const d = new Date(dateStr)
  const now = new Date()
  const diffH = Math.floor((now.getTime() - d.getTime()) / (1000 * 60 * 60))
  const diffD = Math.floor(diffH / 24)
  if (diffH < 1) return 'Just now'
  if (diffH < 24) return `${diffH}h ago`
  if (diffD < 7) return `${diffD}d ago`
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

export default function NewsPage() {
  const [categories, setCategories] = useState<Category[]>([])
  const [loading, setLoading] = useState(true)
  const [activeCategory, setActiveCategory] = useState<string | null>(null)
  const [expanded, setExpanded] = useState<Set<string>>(new Set())

  useEffect(() => { fetchArticles() }, [])

  async function fetchArticles() {
    setLoading(true)
    try {
      const { data } = await podcastsAPI.today()
      const podcasts: { id: string; status: string; articles?: Article[] }[] = data ?? []
      // Aggregate articles from all ready category podcasts
      const allArticles: Article[] = podcasts
        .filter(p => p.status === 'ready' && p.articles)
        .flatMap(p => p.articles!)
      const cats = groupByCategory(allArticles)
      setCategories(cats)
      setExpanded(new Set(cats.map(c => c.key)))
    } finally {
      setLoading(false)
    }
  }

  function toggleExpanded(key: string) {
    setExpanded(prev => {
      const next = new Set(prev)
      next.has(key) ? next.delete(key) : next.add(key)
      return next
    })
  }

  const displayed = activeCategory
    ? categories.filter(c => c.key === activeCategory)
    : categories

  const totalArticles = categories.reduce((n, c) => n + c.articles.length, 0)

  if (loading) return (
    <div className="flex items-center justify-center h-full">
      <div className="w-8 h-8 border-2 border-orange-500 border-t-transparent rounded-full animate-spin" />
    </div>
  )

  return (
    <div className="max-w-3xl mx-auto px-4 md:px-8 py-6 md:py-12 pb-20 md:pb-12">
      <div className="mb-8">
        <h2 className="text-2xl font-bold text-white mb-1">Today's News</h2>
        <p className="text-gray-500 text-sm">
          {totalArticles} articles across {categories.length} categories
        </p>
      </div>

      {categories.length === 0 ? (
        <div className="text-center py-20 text-gray-500">
          No articles yet — generate today's brief first
        </div>
      ) : (
        <>
          {/* Category filter pills */}
          <div className="flex flex-wrap gap-2 mb-8">
            <button
              onClick={() => setActiveCategory(null)}
              className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                activeCategory === null
                  ? 'bg-orange-500 text-white'
                  : 'bg-[#1a1a1a] text-gray-400 hover:text-white border border-[#2a2a2a]'
              }`}
            >
              All
            </button>
            {categories.map(c => {
              const Icon = c.Icon
              return (
                <button
                  key={c.key}
                  onClick={() => setActiveCategory(activeCategory === c.key ? null : c.key)}
                  className={`flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                    activeCategory === c.key
                      ? 'bg-orange-500 text-white'
                      : 'bg-[#1a1a1a] text-gray-400 hover:text-white border border-[#2a2a2a]'
                  }`}
                >
                  <Icon size={11} />
                  {c.label}
                  <span className={activeCategory === c.key ? 'text-orange-200' : 'text-gray-600'}>
                    {c.articles.length}
                  </span>
                </button>
              )
            })}
          </div>

          {/* Category sections */}
          <div className="space-y-4">
            {displayed.map(cat => {
              const isOpen = expanded.has(cat.key)
              const Icon = cat.Icon
              return (
                <div key={cat.key} className="bg-[#1a1a1a] rounded-2xl overflow-hidden">
                  <button
                    onClick={() => toggleExpanded(cat.key)}
                    className="w-full flex items-center justify-between px-4 md:px-6 py-4 hover:bg-[#222] transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-orange-500/10 flex items-center justify-center shrink-0">
                        <Icon size={15} className="text-orange-500" />
                      </div>
                      <span className="text-white font-semibold">{cat.label}</span>
                      <span className="text-xs text-gray-600 bg-[#111] px-2 py-0.5 rounded-full">
                        {cat.articles.length} {cat.articles.length === 1 ? 'article' : 'articles'}
                      </span>
                    </div>
                    <ChevronDown
                      size={16}
                      className={`text-gray-500 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
                    />
                  </button>

                  {isOpen && (
                    <div className="border-t border-[#242424]">
                      {cat.articles.map((article, idx) => (
                        <Link
                          key={article.id}
                          href={`/dashboard/read?id=${article.id}`}
                          className={`flex items-start gap-4 px-4 md:px-6 py-4 hover:bg-[#222] transition-colors group ${
                            idx < cat.articles.length - 1 ? 'border-b border-[#1e1e1e]' : ''
                          }`}
                        >
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-1">
                              {article.source && (
                                <span className="text-xs font-semibold text-orange-500 uppercase tracking-wider">
                                  {article.source}
                                </span>
                              )}
                              {article.published_at && (
                                <>
                                  {article.source && <span className="text-gray-700 text-xs">·</span>}
                                  <span className="text-xs text-gray-600">{formatDate(article.published_at)}</span>
                                </>
                              )}
                            </div>
                            <h3 className="text-white text-sm font-medium leading-snug group-hover:text-orange-400 transition-colors mb-1">
                              {article.title}
                            </h3>
                            {article.snippet && (
                              <p className="text-gray-500 text-xs line-clamp-2 leading-relaxed">
                                {article.snippet}
                              </p>
                            )}
                          </div>
                          <ExternalLink size={14} className="text-gray-600 group-hover:text-orange-500 transition-colors shrink-0 mt-1" />
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}
