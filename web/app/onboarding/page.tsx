'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { interestsAPI } from '@/lib/api'
import {
  Cpu, BarChart2, Landmark, Microscope, Trophy,
  Film, Heart, TrendingUp, Palette, MapPin, X, Search, Plus, Loader2, Globe, ArrowRight,
} from 'lucide-react'

type Interest = { id: string; name: string; type: string }

const CATEGORIES = [
  { type: 'technology',    label: 'Technology',    Icon: Cpu,        desc: 'AI, software, startups',
    suggestions: ['Artificial Intelligence', 'OpenAI', 'Apple', 'Google', 'NVIDIA', 'Microsoft', 'Meta', 'Tesla', 'Cybersecurity', 'Cloud Computing', 'Robotics', 'Quantum Computing', 'Electric Vehicles', 'Semiconductor'] },
  { type: 'business',      label: 'Business',      Icon: BarChart2,  desc: 'Economy, markets, companies',
    suggestions: ['Startups', 'Venture Capital', 'Amazon', 'Wall Street', 'Supply Chain', 'Remote Work', 'Mergers & Acquisitions', 'Retail', 'E-Commerce', 'Real Estate', 'Goldman Sachs', 'BlackRock'] },
  { type: 'politics',      label: 'Politics',      Icon: Landmark,   desc: 'Government, policy, elections',
    suggestions: ['Donald Trump', 'US Congress', 'European Union', 'United Nations', 'NATO', 'Elections', 'Immigration Policy', 'Trade Wars', 'Geopolitics', 'White House', 'UK Parliament', 'Diplomacy'] },
  { type: 'science',       label: 'Science',       Icon: Microscope, desc: 'Research, space, environment',
    suggestions: ['NASA', 'SpaceX', 'Climate Change', 'CERN', 'Gene Editing', 'Astronomy', 'Ocean Research', 'Physics', 'Biology', 'Mars Mission', 'Renewable Energy', 'Nuclear Fusion'] },
  { type: 'sports',        label: 'Sports',        Icon: Trophy,     desc: 'Football, basketball, tennis',
    suggestions: ['NFL', 'NBA', 'Premier League', 'Champions League', 'Tennis', 'Formula 1', 'Olympics', 'Cricket', 'Golf', 'UFC', 'MLB', 'FIFA World Cup'] },
  { type: 'entertainment', label: 'Entertainment', Icon: Film,       desc: 'Movies, music, TV',
    suggestions: ['Netflix', 'Hollywood', 'Spotify', 'Grammy Awards', 'Box Office', 'Video Games', 'Streaming Wars', 'Celebrity News', 'Disney', 'Taylor Swift', 'Oscar Awards'] },
  { type: 'health',        label: 'Health',        Icon: Heart,      desc: 'Medicine, wellness, fitness',
    suggestions: ['Cancer Research', 'Mental Health', 'FDA', 'Nutrition', 'Longevity', 'Vaccines', 'Healthcare Policy', 'Fitness', 'Sleep Science', 'Weight Loss', 'Pharmaceuticals'] },
  { type: 'finance',       label: 'Finance',       Icon: TrendingUp, desc: 'Stocks, crypto, investing',
    suggestions: ['Bitcoin', 'Ethereum', 'Federal Reserve', 'Interest Rates', 'S&P 500', 'Gold', 'Oil Prices', 'Hedge Funds', 'IPOs', 'Crypto', 'Forex', 'Inflation'] },
  { type: 'culture',       label: 'Culture',       Icon: Palette,    desc: 'Art, society, trends',
    suggestions: ['Fashion Week', 'Social Media Trends', 'Architecture', 'Food & Dining', 'Books', 'Travel', 'Art World', 'Gen Z Trends', 'Sustainability', 'Viral Moments'] },
  { type: 'topic',         label: 'World News',    Icon: Globe,      desc: 'Global headlines & events',
    suggestions: ['Breaking News', 'International Relations', 'Humanitarian Crisis', 'War & Conflict', 'Global Economy', 'Climate Summit', 'United Nations', 'Diplomacy', 'Refugees', 'Global Health', 'Nuclear', 'Sanctions'] },
] as const

const POPULAR_LOCATIONS = [
  'United States', 'United Kingdom', 'Canada', 'Australia',
  'Nigeria', 'Kenya', 'South Africa', 'Ghana', 'Egypt', 'Ethiopia',
  'India', 'China', 'Japan', 'Singapore', 'South Korea',
  'Germany', 'France', 'Italy', 'Spain', 'Netherlands',
  'Brazil', 'Mexico', 'Argentina',
  'UAE', 'Saudi Arabia', 'Israel',
  'Europe', 'Africa', 'Asia', 'Middle East', 'Latin America', 'Southeast Asia',
]

const MIN = 3

export default function OnboardingPage() {
  const router = useRouter()
  const [interests, setInterests] = useState<Interest[]>([])
  const [saving, setSaving] = useState<string | null>(null)
  const [continuing, setContinuing] = useState(false)

  const [inputValue, setInputValue] = useState('')
  const [detectedCategory, setDetectedCategory] = useState<string | null>(null)
  const [categorizing, setCategorizing] = useState(false)
  const [expandedType, setExpandedType] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<'topics' | 'locations'>('topics')
  const [locationSearch, setLocationSearch] = useState('')

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  function isAdded(name: string, type: string) {
    return interests.some(i => i.name.toLowerCase() === name.toLowerCase() && i.type === type)
  }

  function getInterestId(name: string, type: string) {
    return interests.find(i => i.name.toLowerCase() === name.toLowerCase() && i.type === type)?.id
  }

  async function toggle(name: string, type: string) {
    const key = `${type}:${name}`
    setSaving(key)
    try {
      const existing = getInterestId(name, type)
      if (existing) {
        await interestsAPI.delete(existing)
        setInterests(prev => prev.filter(i => i.id !== existing))
      } else {
        const { data } = await interestsAPI.create(name, type)
        setInterests(prev => [...prev, data])
      }
    } finally {
      setSaving(null)
    }
  }

  function handleInputChange(val: string) {
    setInputValue(val)
    setDetectedCategory(null)
    if (debounceRef.current) clearTimeout(debounceRef.current)
    if (val.trim().length < 2) return
    debounceRef.current = setTimeout(async () => {
      setCategorizing(true)
      try {
        const { data } = await interestsAPI.categorize(val.trim())
        setDetectedCategory(data.category)
      } finally {
        setCategorizing(false)
      }
    }, 600)
  }

  async function handleCustomAdd() {
    const name = inputValue.trim()
    if (!name) return
    let category = detectedCategory
    if (!category) {
      if (debounceRef.current) clearTimeout(debounceRef.current)
      setCategorizing(true)
      try {
        const { data } = await interestsAPI.categorize(name)
        category = data.category
        setDetectedCategory(category)
      } catch {
        category = 'topic'
      } finally {
        setCategorizing(false)
      }
    }
    await toggle(name, category!)
    setInputValue('')
    setDetectedCategory(null)
  }

  function handleCategoryClick(type: string, label: string) {
    setExpandedType(prev => prev === type ? null : type)
    toggle(label, type)
  }

  async function handleContinue() {
    setContinuing(true)
    router.push('/dashboard')
  }

  const topicInterests = interests.filter(i => i.type !== 'location')
  const locationInterests = interests.filter(i => i.type === 'location')
  const filteredLocations = locationSearch.trim()
    ? POPULAR_LOCATIONS.filter(l => l.toLowerCase().includes(locationSearch.toLowerCase()))
    : POPULAR_LOCATIONS
  const expandedCategory = CATEGORIES.find(c => c.type === expandedType) ?? null
  const categoryIconMap = Object.fromEntries(CATEGORIES.map(c => [c.type, c.Icon]))
  const ready = interests.length >= MIN

  return (
    <div className="min-h-screen bg-[#0f0f0f] flex flex-col">

      {/* Top bar */}
      <div className="flex items-center justify-between px-4 md:px-8 pt-6 pb-4 shrink-0">
        <span className="text-orange-500 text-sm font-bold tracking-wide">Morning Brew</span>
        <button
          onClick={() => router.push('/dashboard')}
          className="text-gray-600 hover:text-gray-400 text-sm transition-colors"
        >
          Skip for now
        </button>
      </div>

      {/* Hero */}
      <div className="px-4 md:px-8 pb-6">
        <h1 className="text-2xl md:text-3xl font-bold text-white leading-tight">What interests you?</h1>
        <p className="text-gray-500 text-sm mt-1">
          Pick at least {MIN} topics to personalise your daily audio brief.
        </p>
      </div>

      {/* Main content — same as interests page */}
      <div className="flex-1 overflow-y-auto px-4 md:px-8 pb-40">

        {/* Custom add input */}
        <div className="bg-[#1a1a1a] rounded-2xl p-4 mb-6 border border-[#2a2a2a]">
          <div className="flex gap-3 items-center">
            <div className="relative flex-1">
              <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-600 pointer-events-none" />
              <input
                value={inputValue}
                onChange={e => handleInputChange(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') handleCustomAdd() }}
                placeholder="Type anything — e.g. Elon Musk, crypto, Premier League..."
                className="w-full bg-[#111] text-white rounded-xl pl-9 pr-4 py-2.5 text-sm border border-[#2a2a2a] outline-none focus:border-orange-500 transition-colors placeholder-gray-600"
              />
            </div>
            <button
              onClick={handleCustomAdd}
              disabled={!inputValue.trim() || saving !== null}
              className="flex items-center gap-1.5 px-4 py-2.5 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-sm font-semibold transition-colors disabled:opacity-40 shrink-0"
            >
              <Plus size={15} />
              Add
            </button>
          </div>
          <div className="h-7 mt-2.5 flex items-center">
            {categorizing && (
              <span className="flex items-center gap-1.5 text-gray-500 text-xs">
                <Loader2 size={12} className="animate-spin" />
                Detecting category...
              </span>
            )}
            {detectedCategory && !categorizing && (() => {
              const cat = CATEGORIES.find(c => c.type === detectedCategory)
              const Icon = cat?.Icon
              return (
                <span className="flex items-center gap-1.5 text-sm text-gray-400">
                  Will be added as
                  <span className="flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-orange-500/15 border border-orange-500/30 text-orange-400 font-medium text-xs">
                    {Icon && <Icon size={11} />}
                    {cat?.label ?? detectedCategory}
                  </span>
                </span>
              )
            })()}
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 bg-[#1a1a1a] rounded-xl p-1 mb-6 w-full md:w-fit">
          {(['topics', 'locations'] as const).map(tab => (
            <button key={tab} onClick={() => setActiveTab(tab)}
              className={`flex-1 md:flex-none px-5 py-2 rounded-lg text-sm font-medium capitalize transition-colors ${
                activeTab === tab ? 'bg-orange-500 text-white' : 'text-gray-500 hover:text-white'
              }`}>
              {tab === 'locations'
                ? <span className="flex items-center gap-2 justify-center"><MapPin size={14} />Locations</span>
                : 'Topics'}
            </button>
          ))}
        </div>

        {/* Topics tab */}
        {activeTab === 'topics' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              {CATEGORIES.map(({ type, label, Icon, desc }) => {
                const added = isAdded(label, type)
                const expanded = expandedType === type
                return (
                  <button
                    key={type}
                    onClick={() => handleCategoryClick(type, label)}
                    disabled={saving === `${type}:${label}`}
                    className={`relative flex flex-col items-start gap-2 p-4 rounded-2xl border transition-all duration-150 text-left ${
                      added || expanded
                        ? 'bg-orange-500/10 border-orange-500 text-white'
                        : 'bg-[#1a1a1a] border-[#2a2a2a] text-gray-400 hover:border-orange-500/40 hover:text-white'
                    } disabled:opacity-50`}
                  >
                    <Icon size={20} className={added || expanded ? 'text-orange-400' : 'text-gray-500'} />
                    <div>
                      <p className={`text-sm font-semibold ${added || expanded ? 'text-white' : ''}`}>{label}</p>
                      <p className="text-xs text-gray-600 mt-0.5 leading-tight">{desc}</p>
                    </div>
                    {added && <div className="absolute top-3 right-3 w-2 h-2 rounded-full bg-orange-500" />}
                  </button>
                )
              })}
            </div>

            {expandedCategory && (
              <div className="bg-[#1a1a1a] rounded-2xl p-5 border border-orange-500/20">
                <p className="text-xs text-gray-500 uppercase tracking-widest mb-3">
                  Popular in {expandedCategory.label}
                </p>
                <div className="flex flex-wrap gap-2">
                  {expandedCategory.suggestions.map(name => {
                    const added = isAdded(name, expandedCategory.type)
                    const busy = saving === `${expandedCategory.type}:${name}`
                    return (
                      <button
                        key={name}
                        onClick={() => toggle(name, expandedCategory.type)}
                        disabled={busy}
                        className={`flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-medium border transition-all duration-150 ${
                          added
                            ? 'bg-orange-500 border-orange-500 text-white'
                            : 'bg-[#111] border-[#2a2a2a] text-gray-400 hover:border-orange-500/50 hover:text-white'
                        } disabled:opacity-50`}
                      >
                        {added ? <X size={10} /> : <Plus size={10} />}
                        {name}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            {topicInterests.length > 0 && (
              <div>
                <p className="text-gray-600 text-xs uppercase tracking-widest mb-3 mt-2">Your topics</p>
                <div className="flex flex-wrap gap-2">
                  {topicInterests.map(i => {
                    const Icon = categoryIconMap[i.type] ?? Cpu
                    return (
                      <span key={i.id}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-[#1a1a1a] border border-[#2a2a2a] rounded-full text-gray-300 text-sm">
                        <Icon size={12} className="text-orange-500 shrink-0" />
                        {i.name}
                        <button onClick={() => toggle(i.name, i.type)} className="text-gray-600 hover:text-red-400 transition-colors ml-0.5">
                          <X size={12} />
                        </button>
                      </span>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Locations tab */}
        {activeTab === 'locations' && (
          <div className="space-y-5">
            <p className="text-gray-500 text-sm">Get news from specific countries or regions</p>
            <div className="relative">
              <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-600 pointer-events-none" />
              <input
                value={locationSearch}
                onChange={e => setLocationSearch(e.target.value)}
                placeholder="Search country or region..."
                className="w-full bg-[#1a1a1a] text-white rounded-xl pl-9 pr-4 py-3 text-sm border border-[#2a2a2a] outline-none focus:border-orange-500 transition-colors placeholder-gray-600"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              {filteredLocations.map(loc => {
                const added = isAdded(loc, 'location')
                const busy = saving === `location:${loc}`
                return (
                  <button
                    key={loc}
                    onClick={() => toggle(loc, 'location')}
                    disabled={busy}
                    className={`flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-medium border transition-all duration-150 ${
                      added
                        ? 'bg-orange-500 border-orange-500 text-white'
                        : 'bg-[#1a1a1a] border-[#2a2a2a] text-gray-400 hover:border-orange-500/50 hover:text-white'
                    } disabled:opacity-50`}
                  >
                    <MapPin size={12} className={added ? 'text-orange-200' : 'text-gray-600'} />
                    {loc}
                  </button>
                )
              })}
              {filteredLocations.length === 0 && (
                <p className="text-gray-600 text-sm py-2">No matches</p>
              )}
            </div>
            {locationInterests.length > 0 && (
              <div>
                <p className="text-gray-600 text-xs uppercase tracking-widest mb-3">Your locations</p>
                <div className="flex flex-wrap gap-2">
                  {locationInterests.map(i => (
                    <span key={i.id}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-[#1a1a1a] border border-[#2a2a2a] rounded-full text-gray-300 text-sm">
                      <MapPin size={12} className="text-orange-500 shrink-0" />
                      {i.name}
                      <button onClick={() => toggle(i.name, i.type)} className="text-gray-600 hover:text-red-400 transition-colors ml-0.5">
                        <X size={12} />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Sticky footer CTA */}
      <div className="fixed bottom-0 left-0 right-0 bg-[#0f0f0f]/95 backdrop-blur border-t border-[#1a1a1a] px-4 md:px-8 py-4">
        <div className="max-w-2xl mx-auto flex items-center gap-4">
          <div className="flex-1">
            <p className="text-sm text-white font-medium">
              {interests.length} selected
              {!ready && <span className="text-gray-500 font-normal"> — {MIN - interests.length} more to go</span>}
            </p>
          </div>
          <button
            onClick={handleContinue}
            disabled={!ready || continuing}
            className={`flex items-center gap-2 px-6 py-3 rounded-xl font-semibold text-sm transition-all ${
              ready
                ? 'bg-orange-500 hover:bg-orange-600 text-white'
                : 'bg-[#1a1a1a] text-gray-600 cursor-not-allowed border border-[#2a2a2a]'
            }`}
          >
            {continuing ? <Loader2 size={16} className="animate-spin" /> : <ArrowRight size={16} />}
            {continuing ? 'Loading...' : ready ? 'Build my brief' : `Pick ${MIN - interests.length} more`}
          </button>
        </div>
      </div>

    </div>
  )
}
