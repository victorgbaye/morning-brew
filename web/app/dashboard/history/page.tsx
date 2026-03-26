'use client'

import { useEffect, useRef, useState } from 'react'
import { podcastsAPI } from '@/lib/api'
import { Play, Pause, SkipBack, SkipForward, Loader2 } from 'lucide-react'

type Article = {
  id: string
  interest_name?: string
  title: string
  url: string
  source?: string
  published_at?: string
}

type Episode = {
  id: string
  interest_id?: string
  interest_name?: string
  title: string
  audio_url?: string
  duration_s?: number
  status: 'pending' | 'generating' | 'ready' | 'failed'
  generated_at?: string
  created_at: string
  articles?: Article[]
}

type DayGroup = {
  label: string
  date: string
  episodes: Episode[]
}

function groupByDay(episodes: Episode[]): DayGroup[] {
  const map = new Map<string, Episode[]>()
  for (const ep of episodes) {
    const d = new Date(ep.created_at)
    const key = d.toDateString()
    if (!map.has(key)) map.set(key, [])
    map.get(key)!.push(ep)
  }
  return Array.from(map.entries()).map(([key, eps]) => {
    const d = new Date(key)
    const now = new Date()
    const diffD = Math.floor((now.getTime() - d.getTime()) / (1000 * 60 * 60 * 24))
    const label = diffD === 0 ? 'Today' : diffD === 1 ? 'Yesterday'
      : diffD < 7 ? d.toLocaleDateString('en-US', { weekday: 'long' })
      : d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: diffD > 365 ? 'numeric' : undefined })
    return { label, date: key, episodes: eps }
  })
}

function formatTime(s: number): string {
  if (!isFinite(s) || isNaN(s)) return '0:00'
  const m = Math.floor(s / 60)
  const sec = Math.floor(s % 60)
  return `${m}:${sec.toString().padStart(2, '0')}`
}

function formatArticleDate(dateStr?: string): string {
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

export default function HistoryPage() {
  const [groups, setGroups] = useState<DayGroup[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [loadingArticles, setLoadingArticles] = useState(false)
  const [activeTab, setActiveTab] = useState<'articles' | 'queue'>('queue')

  const audioRef = useRef<HTMLAudioElement | null>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [isSeeking, setIsSeeking] = useState(false)

  useEffect(() => { fetchHistory() }, [])

  async function fetchHistory() {
    try {
      const { data } = await podcastsAPI.history()
      setGroups(groupByDay(data ?? []))
    } finally {
      setLoading(false)
    }
  }

  // Flatten all episodes for prev/next navigation within a day
  function getDayEpisodes(ep: Episode): Episode[] {
    for (const g of groups) {
      if (g.episodes.some(e => e.id === ep.id)) return g.episodes
    }
    return []
  }

  function findEpisode(id: string): Episode | null {
    for (const g of groups) {
      const ep = g.episodes.find(e => e.id === id)
      if (ep) return ep
    }
    return null
  }

  async function selectEpisode(ep: Episode) {
    if (selectedId === ep.id) { setSelectedId(null); audioRef.current?.pause(); return }
    audioRef.current?.pause()
    setIsPlaying(false)
    setCurrentTime(0)
    setDuration(0)
    setSelectedId(ep.id)
    setActiveTab('queue')

    if (!ep.articles) {
      setLoadingArticles(true)
      try {
        const { data } = await podcastsAPI.articles(ep.id)
        setGroups(prev => prev.map(g => ({
          ...g,
          episodes: g.episodes.map(e => e.id === ep.id ? { ...e, articles: data } : e)
        })))
      } finally {
        setLoadingArticles(false)
      }
    }
  }

  const selected = selectedId ? findEpisode(selectedId) : null
  const dayEpisodes = selected ? getDayEpisodes(selected) : []
  const selectedIdx = dayEpisodes.findIndex(e => e.id === selectedId)
  const articles = selected?.articles ?? []

  function seekTo(s: number) {
    if (!audioRef.current) return
    audioRef.current.currentTime = s
    setCurrentTime(s)
  }

  function updateSeek(e: React.MouseEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect()
    seekTo(Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)) * duration)
  }

  function handlePrev() {
    const prev = dayEpisodes.slice(0, selectedIdx).reverse().find(e => e.status === 'ready')
    if (prev) selectEpisode(prev)
  }

  function handleNext() {
    const next = dayEpisodes.slice(selectedIdx + 1).find(e => e.status === 'ready')
    if (next) selectEpisode(next)
  }

  return (
    <div className="max-w-2xl mx-auto px-4 md:px-8 py-6 md:py-12 pb-20 md:pb-12">
      <h2 className="text-2xl font-bold text-white mb-1">History</h2>
      <p className="text-gray-500 text-sm mb-10">Your previous morning briefs</p>

      {loading ? (
        <div className="flex justify-center py-20">
          <div className="w-8 h-8 border-2 border-orange-500 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : groups.length === 0 ? (
        <div className="bg-[#1a1a1a] rounded-2xl p-12 text-center">
          <p className="text-gray-500">No previous briefs yet</p>
        </div>
      ) : (
        <div className="space-y-8">
          {groups.map(group => (
            <div key={group.date}>
              {/* Day label */}
              <div className="flex items-center gap-3 mb-3">
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-widest">{group.label}</p>
                <div className="flex-1 h-px bg-[#1e1e1e]" />
                <p className="text-xs text-gray-700">{group.episodes.filter(e => e.status === 'ready').length} episodes</p>
              </div>

              {/* Episode cards */}
              <div className="space-y-2">
                {group.episodes.map(ep => {
                  const isSelected = selectedId === ep.id
                  const isReady = ep.status === 'ready'
                  return (
                    <div key={ep.id} className="bg-[#1a1a1a] rounded-2xl overflow-hidden">
                      {/* Episode row */}
                      <button
                        onClick={() => isReady && selectEpisode(ep)}
                        disabled={!isReady}
                        className={`w-full flex items-center gap-4 px-5 py-4 text-left transition-colors ${
                          isReady ? 'hover:bg-[#222]' : 'opacity-50 cursor-default'
                        }`}
                      >
                        <div className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                          isSelected ? 'bg-orange-500' : 'bg-[#111]'
                        }`}>
                          {ep.status === 'generating' || ep.status === 'pending'
                            ? <Loader2 size={15} className="text-gray-500 animate-spin" />
                            : isSelected && isPlaying
                            ? <Pause size={15} className="text-white" />
                            : <Play size={15} className={`${isSelected ? 'text-white' : 'text-gray-500'} ml-0.5`} />
                          }
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-white text-sm font-semibold truncate">
                            {ep.interest_name ?? ep.title}
                          </p>
                          <p className="text-gray-600 text-xs mt-0.5">
                            {isReady && ep.duration_s ? formatTime(ep.duration_s) : ep.status}
                          </p>
                        </div>
                        <svg className={`w-4 h-4 text-gray-600 shrink-0 transition-transform duration-200 ${isSelected ? 'rotate-180' : ''}`}
                          fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                        </svg>
                      </button>

                      {/* Expanded player */}
                      {isSelected && (
                        <div className="border-t border-[#242424]">
                          {selected?.audio_url && (
                            <audio
                              key={selected.id}
                              ref={audioRef}
                              src={selected.audio_url}
                              onLoadedMetadata={e => setDuration(e.currentTarget.duration)}
                              onTimeUpdate={e => { if (!isSeeking) setCurrentTime(e.currentTarget.currentTime) }}
                              onPlay={() => setIsPlaying(true)}
                              onPause={() => setIsPlaying(false)}
                              onEnded={() => { setIsPlaying(false); setCurrentTime(0); handleNext() }}
                            />
                          )}

                          <div className="px-4 md:px-6 pt-5 pb-4">
                            <div
                              className="relative h-1.5 bg-[#2a2a2a] rounded-full cursor-pointer mb-2 select-none"
                              onMouseDown={e => { setIsSeeking(true); updateSeek(e) }}
                              onMouseMove={e => { if (isSeeking) updateSeek(e) }}
                              onMouseUp={e => { updateSeek(e); setIsSeeking(false) }}
                              onMouseLeave={() => setIsSeeking(false)}
                            >
                              <div className="absolute inset-y-0 left-0 bg-orange-500 rounded-full pointer-events-none"
                                style={{ width: duration > 0 ? `${(currentTime / duration) * 100}%` : '0%' }} />
                              <div className="absolute top-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-white shadow pointer-events-none"
                                style={{ left: duration > 0 ? `calc(${(currentTime / duration) * 100}% - 6px)` : '-6px' }} />
                            </div>
                            <div className="flex justify-between text-xs text-gray-600 mb-5">
                              <span>{formatTime(currentTime)}</span>
                              <span>{formatTime(duration)}</span>
                            </div>
                            <div className="flex items-center justify-center gap-6">
                              <button onClick={handlePrev}
                                disabled={!dayEpisodes.slice(0, selectedIdx).some(e => e.status === 'ready')}
                                className="text-gray-500 hover:text-white transition-colors disabled:opacity-30">
                                <SkipBack size={20} />
                              </button>
                              <button onClick={() => isPlaying ? audioRef.current?.pause() : audioRef.current?.play()}
                                className="w-14 h-14 rounded-full bg-orange-500 hover:bg-orange-600 flex items-center justify-center transition-colors shadow-lg">
                                {isPlaying ? <Pause size={22} className="text-white" /> : <Play size={22} className="text-white ml-0.5" />}
                              </button>
                              <button onClick={handleNext}
                                disabled={!dayEpisodes.slice(selectedIdx + 1).some(e => e.status === 'ready')}
                                className="text-gray-500 hover:text-white transition-colors disabled:opacity-30">
                                <SkipForward size={20} />
                              </button>
                            </div>
                          </div>

                          {/* Tabs */}
                          {loadingArticles ? (
                            <div className="flex justify-center py-6 border-t border-[#242424]">
                              <Loader2 size={20} className="text-orange-500 animate-spin" />
                            </div>
                          ) : (
                            <div className="border-t border-[#242424]">
                              <div className="flex border-b border-[#242424]">
                                {(['queue', 'articles'] as const).map(tab => (
                                  <button key={tab} onClick={() => setActiveTab(tab)}
                                    className={`flex-1 py-3 text-xs font-semibold uppercase tracking-wider transition-colors ${
                                      activeTab === tab ? 'text-orange-500 border-b-2 border-orange-500 -mb-px' : 'text-gray-600 hover:text-gray-400'
                                    }`}>
                                    {tab === 'queue' ? 'More from this day' : ep.interest_name ?? 'Articles'}
                                  </button>
                                ))}
                              </div>

                              {activeTab === 'queue' && dayEpisodes.filter(e => e.id !== ep.id && e.status === 'ready').map(other => (
                                <button key={other.id} onClick={() => selectEpisode(other)}
                                  className="w-full flex items-center gap-4 px-6 py-3.5 text-left hover:bg-[#222] transition-colors border-b border-[#1e1e1e] last:border-0">
                                  <Play size={13} className="text-gray-500 shrink-0 ml-0.5" />
                                  <span className="text-sm text-gray-300">{other.interest_name ?? other.title}</span>
                                  {other.duration_s && <span className="text-xs text-gray-600 ml-auto">{formatTime(other.duration_s)}</span>}
                                </button>
                              ))}

                              {activeTab === 'articles' && articles.map((article, idx) => (
                                <a key={idx} href={article.url} target="_blank" rel="noopener noreferrer"
                                  className="flex flex-col gap-1 px-6 py-4 border-b border-[#1e1e1e] last:border-0 hover:bg-[#222] transition-colors group">
                                  <div className="flex items-start justify-between gap-3">
                                    <p className="text-sm font-medium text-gray-200 group-hover:text-white leading-snug">{article.title}</p>
                                    <svg className="w-3.5 h-3.5 text-gray-600 group-hover:text-orange-500 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                      <path strokeLinecap="round" strokeLinejoin="round" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                                    </svg>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    {article.source && <span className="text-xs text-orange-500/80 font-medium">{article.source}</span>}
                                    {article.source && article.published_at && <span className="text-gray-700 text-xs">·</span>}
                                    {article.published_at && <span className="text-xs text-gray-600">{formatArticleDate(article.published_at)}</span>}
                                  </div>
                                </a>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
