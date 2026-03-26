'use client'

import { useEffect, useRef, useState, useMemo } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { podcastsAPI, articlesAPI, api } from '@/lib/api'
import { useConversation } from '@elevenlabs/react'
import { Play, Pause, SkipBack, SkipForward, RefreshCw, ChevronRight } from 'lucide-react'
import Link from 'next/link'
import ShaderOrb from '@/components/ShaderOrb'
import { getCategoryMeta, CATEGORY_META } from '@/lib/categories'

// ── Types ─────────────────────────────────────────────────────────────────────
type Article = {
  id: string
  title: string
  url: string
  source?: string
  snippet?: string
  image_url?: string
  audio_url?: string
}

type Podcast = {
  id: string
  category: string
  interest_name: string
  title: string
  audio_url?: string
  duration_s?: number
  status: 'pending' | 'generating' | 'ready' | 'failed'
  sections?: string
  articles?: Article[]
}

// Unified playable item for the audio player
type ActiveItem = {
  id: string
  title: string
  subtitle: string
  audioUrl: string
  category: string
  sections?: string
  durationS?: number
}

function formatTime(s: number): string {
  if (!isFinite(s) || isNaN(s)) return '0:00'
  const m = Math.floor(s / 60)
  const sec = Math.floor(s % 60)
  return `${m}:${sec.toString().padStart(2, '0')}`
}

function greeting(): string {
  const h = new Date().getHours()
  if (h < 12) return 'Good morning'
  if (h < 17) return 'Good afternoon'
  return 'Good evening'
}

// ── Compilation Card (first in each section, gradient art) ────────────────────
function CompilationCard({
  podcast, isActive, isPlaying, size = 'section', onClick,
}: {
  podcast: Podcast
  isActive: boolean
  isPlaying: boolean
  size?: 'hero' | 'section'
  onClick: () => void
}) {
  const { Icon, gradient, label } = getCategoryMeta(podcast.category)
  const ready = podcast.status === 'ready'
  const generating = podcast.status === 'generating'
  const w = size === 'hero' ? 'w-32 md:w-36' : 'w-40 md:w-44'
  const imgH = size === 'hero' ? 'h-32 md:h-36' : 'h-40 md:h-44'

  return (
    <div
      onClick={ready ? onClick : undefined}
      className={`flex-shrink-0 ${w} group ${ready ? 'cursor-pointer' : 'cursor-default'}`}
    >
      {/* Art */}
      <div className={`relative w-full ${imgH} bg-gradient-to-br ${gradient} rounded-xl flex items-center justify-center overflow-hidden`}>
        {/* Decorative circles */}
        <div className="absolute -bottom-6 -right-6 w-24 h-24 rounded-full bg-black/20" />
        <div className="absolute -top-4 -left-4 w-16 h-16 rounded-full bg-white/5" />
        <Icon size={42} className="text-white/30 relative z-10" />

        {/* Generating spinner */}
        {generating && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/30">
            <div className="w-6 h-6 border-2 border-white/40 border-t-white rounded-full animate-spin" />
          </div>
        )}

        {/* Playing bars */}
        {isActive && isPlaying && (
          <div className="absolute top-2 left-2 flex items-end gap-0.5 h-4">
            {[2, 4, 3, 5, 3].map((h, i) => (
              <div key={i} className="w-0.5 bg-white rounded-full animate-pulse"
                style={{ height: `${h * 2}px`, animationDelay: `${i * 0.1}s` }} />
            ))}
          </div>
        )}

        {/* Play button */}
        {ready && (
          <div className={`absolute bottom-2 right-2 w-10 h-10 rounded-full bg-white shadow-xl flex items-center justify-center transition-all duration-200 ${
            isActive ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0'
          }`}>
            {isActive && isPlaying
              ? <Pause size={16} className="text-black" />
              : <Play size={16} className="text-black ml-0.5" />}
          </div>
        )}

        {/* Active ring */}
        {isActive && <div className="absolute inset-0 ring-2 ring-white/30 rounded-xl" />}
      </div>

      {/* Text */}
      <div className="px-0.5 pt-2">
        <p className="text-orange-400 text-[10px] font-bold uppercase tracking-widest">
          Today's Update
        </p>
        <p className="text-white text-xs font-semibold leading-snug line-clamp-2 mt-0.5">
          {generating ? `Generating ${label}…` : podcast.title}
        </p>
        {ready && (
          <p className="text-gray-500 text-xs mt-1">
            {Math.round((podcast.duration_s ?? 0) / 60)}m · {podcast.articles?.length ?? 0} stories
          </p>
        )}
      </div>
    </div>
  )
}

// ── Story Card (individual article with image, Spotify-style) ─────────────────
function StoryCard({
  article, category, isActive, isPlaying, isLoading, onClick,
}: {
  article: Article
  category: string
  isActive: boolean
  isPlaying: boolean
  isLoading: boolean
  onClick: () => void
}) {
  const domain = useMemo(() => {
    try { return new URL(article.url).hostname.replace('www.', '') } catch { return '' }
  }, [article.url])

  const faviconUrl = `https://t1.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=${encodeURIComponent(article.url)}&size=256`
  const [imgError, setImgError] = useState(false)
  const [faviconError, setFaviconError] = useState(false)

  const { gradient } = getCategoryMeta(category)
  // Always clickable — will generate audio on-demand if needed
  const primaryImg = article.image_url && !imgError ? article.image_url : null
  const fallbackImg = !faviconError ? faviconUrl : null

  return (
    <div
      onClick={onClick}
      className="flex-shrink-0 w-40 md:w-44 group cursor-pointer"
    >
      {/* Image area */}
      <div className="relative w-full h-40 md:h-44 rounded-xl overflow-hidden bg-[#222]">
        {primaryImg ? (
          <img
            src={primaryImg}
            alt={article.title}
            className="w-full h-full object-cover"
            onError={() => setImgError(true)}
          />
        ) : fallbackImg ? (
          <div className={`w-full h-full bg-gradient-to-br ${gradient} flex items-center justify-center`}>
            <img
              src={fallbackImg}
              alt={article.source || domain}
              className="w-20 h-20 object-contain rounded-xl"
              onError={() => setFaviconError(true)}
            />
          </div>
        ) : (
          // Final fallback: gradient with source initial
          <div className={`w-full h-full bg-gradient-to-br ${gradient} flex items-center justify-center`}>
            <span className="text-white/40 text-4xl font-bold">
              {(article.source || domain || '?')[0].toUpperCase()}
            </span>
          </div>
        )}

        {/* Bottom gradient overlay */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />

        {/* Playing bars */}
        {isActive && isPlaying && (
          <div className="absolute top-2 left-2 flex items-end gap-0.5 h-3">
            {[2, 4, 3, 5, 3].map((h, i) => (
              <div key={i} className="w-0.5 bg-orange-400 rounded-full animate-pulse"
                style={{ height: `${h * 2}px`, animationDelay: `${i * 0.1}s` }} />
            ))}
          </div>
        )}

        {/* Orange play/loading button */}
        <div className={`absolute bottom-2 right-2 w-10 h-10 rounded-full bg-orange-500 shadow-xl flex items-center justify-center transition-all duration-200 ${
          isActive || isLoading ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 translate-y-2 scale-90 group-hover:opacity-100 group-hover:translate-y-0 group-hover:scale-100'
        }`}>
          {isLoading
            ? <div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
            : isActive && isPlaying
              ? <Pause size={16} className="text-white" />
              : <Play size={16} className="text-white ml-0.5" />}
        </div>

        {/* Active ring */}
        {isActive && <div className="absolute inset-0 ring-2 ring-orange-500/60 rounded-xl" />}
      </div>

      {/* Text below image */}
      <div className="px-0.5 pt-2">
        <p className="text-white text-xs font-medium leading-snug line-clamp-2">{article.title}</p>
        <p className="text-gray-500 text-xs mt-1 truncate">{article.source || domain}</p>
      </div>
    </div>
  )
}

// ── Section Row ───────────────────────────────────────────────────────────────
function Section({
  title, subtitle, seeAllHref, children,
}: {
  title: string
  subtitle?: string
  seeAllHref?: string
  children: React.ReactNode
}) {
  return (
    <div>
      <div className="flex items-end justify-between mb-4 px-4 md:px-8">
        <div>
          <h2 className="text-white font-bold text-base md:text-lg">{title}</h2>
          {subtitle && <p className="text-gray-500 text-xs mt-0.5">{subtitle}</p>}
        </div>
        {seeAllHref && (
          <Link href={seeAllHref}
            className="flex items-center gap-1 text-gray-500 hover:text-white text-xs transition-colors">
            See all <ChevronRight size={13} />
          </Link>
        )}
      </div>
      <div className="flex gap-3 md:gap-4 overflow-x-auto px-4 md:px-8 pb-3 scrollbar-hide">
        {children}
      </div>
    </div>
  )
}

// ── Explore Tile ──────────────────────────────────────────────────────────────
function ExploreTile({ category }: { category: string }) {
  const { label, Icon, gradient } = getCategoryMeta(category)
  return (
    <Link href="/dashboard/explore"
      className={`flex-shrink-0 w-36 h-24 bg-gradient-to-br ${gradient} rounded-xl flex flex-col items-center justify-center gap-2 transition-all hover:scale-105 hover:shadow-xl`}
    >
      <Icon size={22} className="text-white" />
      <span className="text-white text-xs font-semibold">{label}</span>
    </Link>
  )
}

// ── Main Page ─────────────────────────────────────────────────────────────────
export default function DashboardPage() {
  const { user } = useAuth()
  const [podcasts, setPodcasts] = useState<Podcast[]>([])
  const [loading, setLoading] = useState(true)
  const [generating, setGenerating] = useState(false)
  const [activeItem, setActiveItem] = useState<ActiveItem | null>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [isSeeking, setIsSeeking] = useState(false)
  const [agentActive, setAgentActive] = useState(false)
  const [loadingArticleId, setLoadingArticleId] = useState<string | null>(null)

  const audioRef = useRef<HTMLAudioElement | null>(null)
  const wasPlayingRef = useRef(false)
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const conversation = useConversation({
    onConnect: () => setAgentActive(true),
    onDisconnect: () => {
      setAgentActive(false)
      if (wasPlayingRef.current) audioRef.current?.play()
    },
  })

  useEffect(() => { fetchToday() }, [])
  useEffect(() => () => {
    if (pollRef.current) clearInterval(pollRef.current)
  }, [])

  async function fetchToday() {
    setLoading(true)
    try {
      const { data } = await podcastsAPI.today()
      const list: Podcast[] = data ?? []
      setPodcasts(list)
    } finally {
      setLoading(false)
    }
  }

  async function handleGenerate() {
    setGenerating(true)
    await podcastsAPI.generate()
    await fetchToday()
    pollRef.current = setInterval(async () => {
      const { data } = await podcastsAPI.today()
      const list: Podcast[] = data ?? []
      setPodcasts(list)
      const allDone = list.length > 0 && list.every(p => p.status === 'ready' || p.status === 'failed')
      if (allDone) { clearInterval(pollRef.current!); setGenerating(false) }
    }, 3000)
  }

  function playItem(item: ActiveItem) {
    if (activeItem?.id === item.id) {
      isPlaying ? audioRef.current?.pause() : audioRef.current?.play()
    } else {
      setActiveItem(item)
      setCurrentTime(0)
      setDuration(0)
    }
  }

  function podcastToItem(p: Podcast): ActiveItem {
    return {
      id: p.id,
      title: p.title,
      subtitle: getCategoryMeta(p.category).label,
      audioUrl: p.audio_url!,
      category: p.category,
      sections: p.sections,
      durationS: p.duration_s,
    }
  }

  function articleToItem(a: Article, p: Podcast, overrideUrl?: string): ActiveItem {
    return {
      id: a.id,
      title: a.title,
      subtitle: a.source || p.interest_name || getCategoryMeta(p.category).label,
      audioUrl: overrideUrl ?? a.audio_url!,
      category: p.category,
    }
  }

  async function handleStoryClick(article: Article, podcast: Podcast) {
    // Already has audio — just play it
    if (article.audio_url) {
      playItem(articleToItem(article, podcast))
      return
    }
    // Toggle pause if already loading/playing this article
    if (activeItem?.id === article.id) {
      isPlaying ? audioRef.current?.pause() : audioRef.current?.play()
      return
    }
    // Generate audio on-demand
    setLoadingArticleId(article.id)
    try {
      const { data } = await articlesAPI.generateAudio(article.id)
      if (data.audio_url) {
        // Update article in state so future clicks are instant
        setPodcasts(prev => prev.map(p =>
          p.id === podcast.id
            ? { ...p, articles: p.articles?.map(a => a.id === article.id ? { ...a, audio_url: data.audio_url } : a) }
            : p
        ))
        playItem(articleToItem(article, podcast, data.audio_url))
      }
    } catch (e) {
      console.error('Failed to generate article audio', e)
    } finally {
      setLoadingArticleId(null)
    }
  }

  useEffect(() => {
    if (!activeItem?.audioUrl || !audioRef.current) return
    audioRef.current.src = activeItem.audioUrl
    audioRef.current.play().catch(() => {})
  }, [activeItem?.id])

  function seekTo(s: number) {
    if (!audioRef.current) return
    audioRef.current.currentTime = s
    setCurrentTime(s)
  }

  // Current chapter label (for compilation podcasts with sections)
  type PodcastSection = { name: string; fraction: number }
  const currentChapter = useMemo(() => {
    if (!activeItem?.sections || duration <= 0) return null
    try {
      const sections: PodcastSection[] = JSON.parse(activeItem.sections)
      const chapters = sections.map(s => ({ name: s.name, startTime: s.fraction * duration }))
      return chapters.reduce<{ name: string; startTime: number } | null>((found, ch) => {
        return currentTime >= ch.startTime ? ch : found
      }, null)
    } catch { return null }
  }, [activeItem?.sections, duration, currentTime])

  function handlePrev() {
    if (playlistIdx > 0) playItem(playlist[playlistIdx - 1])
  }

  function handleNext() {
    if (playlistIdx >= 0 && playlistIdx < playlist.length - 1) playItem(playlist[playlistIdx + 1])
  }

  async function handleVoiceChat() {
    if (agentActive) { await conversation.endSession(); return }
    wasPlayingRef.current = !!(audioRef.current && !audioRef.current.paused)
    if (wasPlayingRef.current) audioRef.current!.pause()
    const { data } = await podcastsAPI.agentToken()
    await conversation.startSession({
      agentId: data.agent_id,
      dynamicVariables: { news_context: data.news_context },
      clientTools: {
        search_news: async ({ query }: { query: string }) => {
          const { data } = await api.get(`/search?q=${encodeURIComponent(query)}`)
          return data.summary ?? 'No results found.'
        },
      },
    })
  }

  const readyPodcasts = podcasts.filter(p => p.status === 'ready')
  const activeCategory = activeItem ? getCategoryMeta(activeItem.category) : null

  // Flat playlist: for each ready podcast → compilation first, then articles with audio
  const playlist = useMemo<ActiveItem[]>(() => {
    const items: ActiveItem[] = []
    for (const p of readyPodcasts) {
      if (p.audio_url) items.push(podcastToItem(p))
      for (const a of p.articles ?? []) {
        if (a.audio_url) items.push(articleToItem(a, p))
      }
    }
    return items
  }, [readyPodcasts])

  const playlistIdx = activeItem ? playlist.findIndex(i => i.id === activeItem.id) : -1

  if (loading) return (
    <div className="flex items-center justify-center h-full">
      <div className="w-8 h-8 border-2 border-orange-500 border-t-transparent rounded-full animate-spin" />
    </div>
  )

  const hasAny = podcasts.length > 0

  return (
    <div className="pb-20 md:pb-28">
      <audio
        ref={audioRef}
        onLoadedMetadata={e => setDuration(e.currentTarget.duration)}
        onTimeUpdate={e => { if (!isSeeking) setCurrentTime(e.currentTarget.currentTime) }}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => {
          setIsPlaying(false)
          setCurrentTime(0)
          // Auto-play next track
          if (playlistIdx >= 0 && playlistIdx < playlist.length - 1) {
            playItem(playlist[playlistIdx + 1])
          }
        }}
      />

      {/* Header */}
      <div className="px-4 md:px-8 pt-4 md:pt-10 pb-4 md:pb-6">
        <h1 className="text-2xl md:text-3xl font-bold text-white">
          {greeting()}, {user?.name?.split(' ')[0]}
        </h1>
        <p className="text-gray-500 mt-1 text-sm">
          {new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
        </p>
      </div>

      {/* Voice orb */}
      <div className="mx-4 md:mx-8 mb-6 md:mb-8 bg-[#1a1a1a] rounded-2xl px-4 md:px-5 py-4 md:py-5 flex items-center gap-4 md:gap-5 border border-[#2a2a2a]">
        <button onClick={handleVoiceChat} className="relative group shrink-0">
          <ShaderOrb active={agentActive} size={80} />
          <div className={`absolute inset-0 rounded-full transition-all duration-300 ${
            agentActive
              ? 'ring-2 ring-orange-500/40 ring-offset-2 ring-offset-[#1a1a1a]'
              : 'group-hover:ring-2 group-hover:ring-white/10 group-hover:ring-offset-2 group-hover:ring-offset-[#1a1a1a]'
          }`} />
        </button>
        <div>
          <p className={`text-sm font-medium ${agentActive ? 'text-orange-400' : 'text-white'}`}>
            {agentActive ? 'Listening — tap to stop' : 'Ask about the news'}
          </p>
          <p className="text-gray-600 text-xs mt-0.5">
            {agentActive ? 'Your AI is ready to answer questions' : 'Tap the orb for a voice conversation'}
          </p>
        </div>
      </div>

      {!hasAny ? (
        /* Empty state */
        <div className="px-8">
          <div className="flex flex-col items-center justify-center py-20 gap-6 bg-[#1a1a1a] rounded-3xl border border-[#2a2a2a]">
            <div className="w-20 h-20 rounded-full bg-[#111] flex items-center justify-center">
              <Play className="text-gray-600" size={32} />
            </div>
            <div className="text-center">
              <h3 className="text-xl font-semibold text-white mb-2">No brief yet today</h3>
              <p className="text-gray-500 text-sm">Generate your personalised audio briefs</p>
            </div>
            <button
              onClick={handleGenerate}
              disabled={generating}
              className="bg-orange-500 hover:bg-orange-600 text-white rounded-xl px-8 py-3 font-semibold transition-colors disabled:opacity-50 flex items-center gap-2"
            >
              {generating && <RefreshCw size={16} className="animate-spin" />}
              {generating ? 'Generating…' : "Generate Today's Brief"}
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-10">

          {/* ── Your Brief Today ── */}
          <Section
            title="Your Brief Today"
            subtitle={`${readyPodcasts.length} of ${podcasts.length} ready`}
          >
            {podcasts.map(p => (
              <CompilationCard
                key={p.id}
                podcast={p}
                size="hero"
                isActive={activeItem?.id === p.id}
                isPlaying={activeItem?.id === p.id && isPlaying}
                onClick={() => p.audio_url && playItem(podcastToItem(p))}
              />
            ))}
            <div className="flex-shrink-0 self-start w-36 h-36 flex items-center justify-center">
              <button
                onClick={handleGenerate}
                disabled={generating || podcasts.some(p => p.status === 'generating')}
                className="w-12 h-12 rounded-full bg-[#1a1a1a] border border-[#2a2a2a] hover:border-orange-500/30 flex items-center justify-center transition-colors disabled:opacity-30"
              >
                <RefreshCw size={18} className={`text-gray-500 ${generating || podcasts.some(p => p.status === 'generating') ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </Section>

          {/* ── Per-interest sections: [Compilation] + [Story cards] ── */}
          {readyPodcasts.map(podcast => {
            const sectionName = podcast.interest_name || getCategoryMeta(podcast.category).label
            const stories = podcast.articles ?? []
            return (
              <Section
                key={podcast.id}
                title={`Because you're interested in ${sectionName}`}
                subtitle={`${stories.length + 1} audio briefs`}
              >
                {/* 1st card: compilation */}
                <CompilationCard
                  podcast={podcast}
                  isActive={activeItem?.id === podcast.id}
                  isPlaying={activeItem?.id === podcast.id && isPlaying}
                  onClick={() => podcast.audio_url && playItem(podcastToItem(podcast))}
                />

                {/* Individual story cards — each plays separate audio */}
                {stories.map(article => (
                  <StoryCard
                    key={article.id}
                    article={article}
                    category={podcast.category}
                    isActive={activeItem?.id === article.id}
                    isPlaying={activeItem?.id === article.id && isPlaying}
                    isLoading={loadingArticleId === article.id}
                    onClick={() => handleStoryClick(article, podcast)}
                  />
                ))}
              </Section>
            )
          })}

          {/* ── Explore more ── */}
          <Section
            title="Explore more"
            subtitle="Discover news beyond your interests"
            seeAllHref="/dashboard/explore"
          >
            {Object.keys(CATEGORY_META)
              .filter(cat => !readyPodcasts.some(p => p.category === cat))
              .slice(0, 8)
              .map(cat => <ExploreTile key={cat} category={cat} />)}
            <Link
              href="/dashboard/explore"
              className="flex-shrink-0 self-center flex items-center gap-2 text-gray-400 hover:text-white text-sm font-medium transition-colors whitespace-nowrap ml-2"
            >
              Browse all <ChevronRight size={16} />
            </Link>
          </Section>

        </div>
      )}

      {/* ── Mini Player ── */}
      {activeItem && (
        <div className="fixed bottom-16 md:bottom-0 left-0 md:left-64 right-0 z-50">
          {/* Thin progress bar — full width, no padding */}
          <div
            className="h-0.5 bg-[#2a2a2a] cursor-pointer"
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
            <div className="h-full bg-orange-500 pointer-events-none transition-all"
              style={{ width: duration > 0 ? `${(currentTime / duration) * 100}%` : '0%' }} />
          </div>

          {/* Player body */}
          <div className="h-16 flex items-center gap-3 px-4 md:px-6 bg-[#161616] border-t border-[#222] shadow-[0_-4px_24px_rgba(0,0,0,0.5)]">

            {/* Art / icon */}
            {activeCategory && (
              <div className={`w-10 h-10 rounded-lg bg-gradient-to-br ${activeCategory.gradient} flex items-center justify-center shrink-0`}>
                <activeCategory.Icon size={18} className="text-white" />
              </div>
            )}

            {/* Title + subtitle */}
            <div className="flex-1 min-w-0">
              <p className="text-white text-sm font-semibold truncate">{activeItem.title}</p>
              <p className="text-gray-500 text-xs truncate">
                {currentChapter?.name ?? activeItem.subtitle}
              </p>
            </div>

            {/* Skip back — desktop only */}
            <button onClick={handlePrev} disabled={playlistIdx <= 0}
              className="hidden md:block text-gray-400 hover:text-white transition-colors disabled:opacity-30">
              <SkipBack size={20} />
            </button>

            {/* Play / Pause — always visible */}
            <button
              onClick={() => isPlaying ? audioRef.current?.pause() : audioRef.current?.play()}
              className="w-10 h-10 rounded-full bg-white flex items-center justify-center hover:scale-105 transition-transform shrink-0"
            >
              {isPlaying
                ? <Pause size={18} className="text-black" />
                : <Play size={18} className="text-black ml-0.5" />}
            </button>

            {/* Skip forward — desktop only */}
            <button onClick={handleNext} disabled={playlistIdx >= playlist.length - 1}
              className="hidden md:block text-gray-400 hover:text-white transition-colors disabled:opacity-30">
              <SkipForward size={20} />
            </button>

            {/* Time — desktop only */}
            <span className="hidden md:block text-gray-500 text-xs font-mono tabular-nums ml-1">
              {formatTime(currentTime)}&nbsp;/&nbsp;{formatTime(duration)}
            </span>
          </div>
        </div>
      )}
    </div>
  )
}
