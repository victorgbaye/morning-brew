'use client'

import { useEffect, useState, Suspense } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import { articlesAPI } from '@/lib/api'
import { ArrowLeft, ExternalLink } from 'lucide-react'

type ArticleContent = {
  title: string
  image?: string
  summary?: string
  content?: string
  source?: string
  url: string
}

type Block =
  | { type: 'heading'; text: string }
  | { type: 'image'; src: string; alt: string }
  | { type: 'list'; items: string[] }
  | { type: 'paragraph'; text: string }

// Keywords that signal boilerplate / cookie consent noise
const BOILERPLATE_KEYWORDS = [
  'we use cookies', 'cookie policy', 'cookie consent', 'accept cookies',
  'accept all cookies', 'reject all', 'manage preferences', 'gdpr',
  'your privacy choices', 'privacy settings', 'opt out of',
  'sign up for our newsletter', 'subscribe to our newsletter',
  'follow us on', 'share this article', 'read more articles',
]

function isBoilerplate(text: string): boolean {
  const lower = text.toLowerCase()
  // Short sections (< 400 chars) that match cookie/tracking keywords
  return text.length < 400 && BOILERPLATE_KEYWORDS.some(kw => lower.includes(kw))
}

// Convert markdown [text](url) links to HTML <a> tags (http/https only)
function linkifyMarkdown(text: string): string {
  return text.replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g,
    (_, label, url) => {
      const safe = encodeURI(decodeURI(url)) // normalise
      return `<a href="${safe}" target="_blank" rel="noopener noreferrer" class="text-orange-400 hover:text-orange-300 underline underline-offset-2 break-words">${label}</a>`
    })
}

function parseContent(markdown: string): Block[] {
  const sections = markdown.split(/\n{2,}/).map(s => s.trim()).filter(Boolean)
  const result: Block[] = []

  for (const section of sections) {
    // Standalone image
    const imgMatch = section.match(/^!\[([^\]]*)\]\(([^)]+)\)$/)
    if (imgMatch) {
      result.push({ type: 'image', src: imgMatch[2], alt: imgMatch[1] })
      continue
    }
    // Heading
    const headingMatch = section.match(/^#{1,3}\s+(.+)/)
    if (headingMatch) {
      const text = headingMatch[1].replace(/\*\*/g, '').trim()
      if (!isBoilerplate(text)) result.push({ type: 'heading', text })
      continue
    }
    // List block
    if (/^[-*+]\s/.test(section) || /^\d+\.\s/.test(section)) {
      const items = section.split('\n')
        .map(l => l.replace(/^[-*+\d.]+\s+/, '').replace(/\*\*(.*?)\*\*/g, '$1').replace(/\*(.*?)\*/g, '$1').trim())
        .filter(Boolean)
      if (items.length > 0 && !isBoilerplate(items.join(' '))) {
        result.push({ type: 'list', items })
      }
      continue
    }
    // Paragraph — preserve links, strip other markdown
    const text = section
      .replace(/\*\*(.*?)\*\*/g, '$1')
      .replace(/\*(.*?)\*/g, '$1')
      .replace(/`(.*?)`/g, '$1')
      .replace(/^>\s+/gm, '')
      .replace(/!\[.*?\]\(.*?\)/g, '') // remove inline images
      .trim()
    if (text.length > 15 && !isBoilerplate(text)) {
      result.push({ type: 'paragraph', text })
    }
  }
  return result
}

function ReaderContent() {
  const params = useSearchParams()
  const router = useRouter()
  const articleId = params.get('id')

  const [content, setContent] = useState<ArticleContent | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!articleId) { setError('No article specified'); setLoading(false); return }
    articlesAPI.content(articleId)
      .then(({ data }) => setContent(data))
      .catch(() => setError('Failed to load article'))
      .finally(() => setLoading(false))
  }, [articleId])

  if (loading) return (
    <div className="flex flex-col items-center justify-center min-h-screen gap-4">
      <div className="w-8 h-8 border-2 border-orange-500 border-t-transparent rounded-full animate-spin" />
      <p className="text-gray-500 text-sm">Loading article...</p>
    </div>
  )

  if (error || !content) return (
    <div className="flex flex-col items-center justify-center min-h-screen gap-4">
      <p className="text-gray-500">{error || 'Article not found'}</p>
      <button onClick={() => router.back()} className="text-orange-500 text-sm hover:text-orange-400">Go back</button>
    </div>
  )

  // Claude returns clean prose paragraphs separated by blank lines
  const paragraphs = content.content
    ? content.content.split(/\n{2,}/).map(p => p.trim()).filter(p => p.length > 0)
    : []

  return (
    <div className="max-w-2xl mx-auto px-4 md:px-6 py-6 md:py-8 pb-24 md:pb-8">
      {/* Back button */}
      <button onClick={() => router.back()}
        className="flex items-center gap-2 text-gray-500 hover:text-white text-sm mb-8 transition-colors group">
        <ArrowLeft size={16} className="group-hover:-translate-x-0.5 transition-transform" />
        Back
      </button>

      {/* Hero image */}
      {content.image && (
        <div className="rounded-2xl overflow-hidden mb-8 bg-[#1a1a1a]">
          <img
            src={content.image}
            alt={content.title}
            className="w-full object-cover max-h-72"
            onError={e => { (e.target as HTMLImageElement).style.display = 'none' }}
          />
        </div>
      )}

      {/* Source badge */}
      {content.source && (
        <p className="text-orange-500 text-xs font-semibold uppercase tracking-widest mb-3">
          {content.source}
        </p>
      )}

      {/* Title */}
      <h1 className="text-2xl font-bold text-white leading-snug mb-4">{content.title}</h1>

      {/* Summary */}
      {content.summary && (
        <p className="text-gray-400 text-base leading-relaxed mb-8 pb-8 border-b border-[#1e1e1e] font-medium">
          {content.summary}
        </p>
      )}

      {/* Article body — clean prose from Claude */}
      {paragraphs.length > 0 ? (
        <div className="space-y-5 mb-12">
          {paragraphs.map((para, i) => (
            <p key={i} className="text-gray-300 text-sm leading-relaxed">{para}</p>
          ))}
        </div>
      ) : (
        <p className="text-gray-600 text-sm mb-12">No content available — read the full article at the source.</p>
      )}

      {/* Source CTA */}
      <a href={content.url} target="_blank" rel="noopener noreferrer"
        className="flex items-center justify-center gap-2 w-full bg-orange-500 hover:bg-orange-600 text-white rounded-xl py-4 font-semibold transition-colors">
        <ExternalLink size={16} />
        Read original article
        {content.source && <span className="text-orange-200 font-normal text-sm">· {content.source}</span>}
      </a>
    </div>
  )
}

export default function ReadPage() {
  return (
    <Suspense fallback={
      <div className="flex items-center justify-center min-h-screen">
        <div className="w-8 h-8 border-2 border-orange-500 border-t-transparent rounded-full animate-spin" />
      </div>
    }>
      <ReaderContent />
    </Suspense>
  )
}
