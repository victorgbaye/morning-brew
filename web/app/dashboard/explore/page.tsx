'use client'

import { useEffect, useRef, useState } from 'react'
import { podcastsAPI, api } from '@/lib/api'
import { useConversation } from '@elevenlabs/react'
import { Play, Pause, SkipBack, SkipForward, Loader2 } from 'lucide-react'
import { getCategoryMeta, CATEGORY_META } from '@/lib/categories'

type Podcast = {
  id: string
  category: string
  title: string
  audio_url?: string
  duration_s?: number
  status: 'pending' | 'generating' | 'ready' | 'failed'
  sections?: string
}

function formatTime(s: number): string {
  if (!isFinite(s) || isNaN(s)) return '0:00'
  const m = Math.floor(s / 60)
  const sec = Math.floor(s % 60)
  return `${m}:${sec.toString().padStart(2, '0')}`
}

function CategoryTile({
  category,
  podcast,
  isActive,
  isPlaying,
  isLoading,
  onClick,
}: {
  category: string
  podcast?: Podcast
  isActive: boolean
  isPlaying: boolean
  isLoading: boolean
  onClick: () => void
}) {
  const { label, Icon, gradient } = getCategoryMeta(category)
  const ready = podcast?.status === 'ready'
  const generating = podcast?.status === 'generating' || isLoading

  return (
    <button
      onClick={onClick}
      className={`relative bg-gradient-to-br ${gradient} rounded-2xl p-5 h-48 flex flex-col justify-between overflow-hidden transition-all duration-200 hover:scale-[1.02] hover:shadow-2xl hover:shadow-black/40 text-left ${
        isActive ? 'ring-2 ring-white/40' : ''
      }`}
    >
      <div className="absolute -bottom-6 -right-6 w-28 h-28 rounded-full bg-black/20" />
      <div className="absolute -bottom-10 -right-10 w-36 h-36 rounded-full bg-black/10" />

      <div className="flex items-start justify-between relative z-10">
        <div className="w-12 h-12 rounded-xl bg-white/15 flex items-center justify-center backdrop-blur-sm">
          <Icon size={24} className="text-white" />
        </div>
        <div className="flex items-center gap-2">
          {generating && (
            <Loader2 size={16} className="text-white/60 animate-spin" />
          )}
          {isActive && isPlaying && (
            <div className="flex items-end gap-0.5 h-4">
              {[3, 5, 4, 6, 4].map((h, i) => (
                <div key={i} className="w-0.5 bg-white rounded-full animate-pulse"
                  style={{ height: `${h * 2}px`, animationDelay: `${i * 0.1}s` }} />
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="relative z-10">
        <h3 className="text-white font-bold text-lg leading-tight">{label}</h3>
        <p className="text-white/60 text-xs mt-1">
          {generating && 'Generating…'}
          {podcast?.status === 'failed' && 'Failed — tap to retry'}
          {ready && `${podcast.duration_s ? `${Math.round(podcast.duration_s / 60)} min · ` : ''}Ready to play`}
          {!podcast && !generating && 'Tap to generate'}
        </p>
      </div>

      {/* Play/action button */}
      <div className={`absolute bottom-4 right-4 w-11 h-11 rounded-full bg-white shadow-lg flex items-center justify-center transition-all duration-200 z-10 ${
        ready ? (isActive ? 'opacity-100 scale-100' : 'opacity-0 scale-90 group-hover:opacity-100') : 'opacity-40'
      }`}>
        {generating
          ? <Loader2 size={16} className="text-black animate-spin" />
          : isActive && isPlaying
          ? <Pause size={16} className="text-black" />
          : <Play size={16} className="text-black ml-0.5" />}
      </div>
    </button>
  )
}

export default function ExplorePage() {
  const [podcasts, setPodcasts] = useState<Podcast[]>([])
  const [loadingCategories, setLoadingCategories] = useState<Set<string>>(new Set())
  const [activePodcast, setActivePodcast] = useState<Podcast | null>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [isSeeking, setIsSeeking] = useState(false)

  const audioRef = useRef<HTMLAudioElement | null>(null)
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => {
    fetchPodcasts()
    return () => { if (pollRef.current) clearInterval(pollRef.current) }
  }, [])

  async function fetchPodcasts() {
    const { data } = await podcastsAPI.today()
    setPodcasts(data ?? [])
  }

  function podcastForCategory(cat: string): Podcast | undefined {
    return podcasts.find(p => p.category === cat)
  }

  async function handleTileClick(category: string) {
    const existing = podcastForCategory(category)

    if (existing?.status === 'ready') {
      // Toggle play/pause
      if (activePodcast?.id === existing.id) {
        isPlaying ? audioRef.current?.pause() : audioRef.current?.play()
      } else {
        setActivePodcast(existing)
        setCurrentTime(0)
        setDuration(0)
      }
      return
    }

    if (existing?.status === 'generating' || loadingCategories.has(category)) return

    // Generate
    setLoadingCategories(prev => new Set([...prev, category]))
    try {
      await podcastsAPI.generateCategory(category)
      // Poll until ready
      pollRef.current = setInterval(async () => {
        const { data } = await podcastsAPI.today()
        const list: Podcast[] = data ?? []
        setPodcasts(list)
        const updated = list.find(p => p.category === category)
        if (updated?.status === 'ready' || updated?.status === 'failed') {
          clearInterval(pollRef.current!)
          setLoadingCategories(prev => {
            const next = new Set(prev)
            next.delete(category)
            return next
          })
          if (updated?.status === 'ready') {
            setActivePodcast(updated)
          }
        }
      }, 3000)
    } catch {
      setLoadingCategories(prev => {
        const next = new Set(prev)
        next.delete(category)
        return next
      })
    }
  }

  useEffect(() => {
    if (!activePodcast?.audio_url || !audioRef.current) return
    audioRef.current.src = activePodcast.audio_url
    audioRef.current.play().catch(() => {})
  }, [activePodcast?.id])

  function seekTo(s: number) {
    if (!audioRef.current) return
    audioRef.current.currentTime = s
    setCurrentTime(s)
  }

  type PodcastSection = { name: string; fraction: number }
  type Chapter = { name: string; startTime: number }

  const chapters: Chapter[] = (() => {
    if (!activePodcast?.sections || duration <= 0) return []
    try {
      const sections: PodcastSection[] = JSON.parse(activePodcast.sections)
      return sections.map(s => ({ name: s.name, startTime: s.fraction * duration }))
    } catch { return [] }
  })()

  const currentChapterIndex = chapters.findIndex(
    (ch, idx) => currentTime >= ch.startTime &&
      (idx === chapters.length - 1 || currentTime < chapters[idx + 1].startTime)
  )
  const currentChapter = chapters[currentChapterIndex] ?? null
  const activeCategory = activePodcast ? getCategoryMeta(activePodcast.category) : null

  const categories = Object.keys(CATEGORY_META)

  return (
    <div className="pb-28 max-w-5xl mx-auto px-8 py-10">
      <audio
        ref={audioRef}
        onLoadedMetadata={e => setDuration(e.currentTarget.duration)}
        onTimeUpdate={e => { if (!isSeeking) setCurrentTime(e.currentTarget.currentTime) }}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => { setIsPlaying(false); setCurrentTime(0) }}
      />

      <div className="mb-8">
        <h1 className="text-3xl font-bold text-white">Explore</h1>
        <p className="text-gray-500 mt-1 text-sm">Discover news from every corner of the world</p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
        {categories.map(cat => {
          const podcast = podcastForCategory(cat)
          return (
            <CategoryTile
              key={cat}
              category={cat}
              podcast={podcast}
              isActive={activePodcast?.id === podcast?.id}
              isPlaying={activePodcast?.id === podcast?.id && isPlaying}
              isLoading={loadingCategories.has(cat)}
              onClick={() => handleTileClick(cat)}
            />
          )
        })}
      </div>

      {/* ── Mini Player ── */}
      {activePodcast && (
        <div className="fixed bottom-0 left-64 right-0 z-50 bg-[#161616] border-t border-[#2a2a2a]">
          <div
            className="h-1 bg-[#2a2a2a] cursor-pointer"
            onMouseDown={e => {
              setIsSeeking(true)
              const rect = e.currentTarget.getBoundingClientRect()
              seekTo(Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)) * duration)
            }}
            onMouseMove={e => {
              if (!isSeeking) return
              const rect = e.currentTarget.getBoundingClientRect()
              seekTo(Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)) * duration)
            }}
            onMouseUp={() => setIsSeeking(false)}
            onMouseLeave={() => setIsSeeking(false)}
          >
            <div className="h-full bg-orange-500 pointer-events-none"
              style={{ width: duration > 0 ? `${(currentTime / duration) * 100}%` : '0%' }} />
          </div>

          <div className="flex items-center gap-4 px-6 py-3">
            <div className="flex items-center gap-3 flex-1 min-w-0">
              {activeCategory && (
                <div className={`w-10 h-10 rounded-lg bg-gradient-to-br ${activeCategory.gradient} flex items-center justify-center shrink-0`}>
                  <activeCategory.Icon size={18} className="text-white" />
                </div>
              )}
              <div className="min-w-0">
                <p className="text-white text-sm font-semibold truncate">{activePodcast.title}</p>
                <p className="text-gray-500 text-xs truncate">{currentChapter?.name ?? activeCategory?.label}</p>
              </div>
            </div>

            <div className="flex items-center gap-5 shrink-0">
              <button
                onClick={() => {
                  if (chapters.length === 0) { seekTo(Math.max(0, currentTime - 15)); return }
                  const idx = currentChapterIndex
                  if (idx > 0 && currentTime - chapters[idx].startTime < 3) seekTo(chapters[idx - 1].startTime)
                  else if (idx >= 0) seekTo(chapters[idx].startTime)
                }}
                className="text-gray-400 hover:text-white transition-colors"
              >
                <SkipBack size={20} />
              </button>
              <button
                onClick={() => isPlaying ? audioRef.current?.pause() : audioRef.current?.play()}
                className="w-10 h-10 rounded-full bg-white flex items-center justify-center hover:scale-105 transition-transform"
              >
                {isPlaying
                  ? <Pause size={18} className="text-black" />
                  : <Play size={18} className="text-black ml-0.5" />}
              </button>
              <button
                onClick={() => {
                  if (chapters.length === 0) { seekTo(Math.min(duration, currentTime + 15)); return }
                  if (currentChapterIndex < chapters.length - 1) seekTo(chapters[currentChapterIndex + 1].startTime)
                }}
                className="text-gray-400 hover:text-white transition-colors"
              >
                <SkipForward size={20} />
              </button>
            </div>

            <div className="flex-1 flex justify-end">
              <span className="text-gray-500 text-xs font-mono tabular-nums">
                {formatTime(currentTime)}&nbsp;/&nbsp;{formatTime(duration)}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
