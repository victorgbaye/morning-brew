import {
  Cpu, BarChart2, Landmark, Microscope, Trophy,
  Film, Heart, TrendingUp, Palette, MapPin, Globe,
  Building2, Users, Zap, Briefcase,
  type LucideIcon,
} from 'lucide-react'

export type CategoryMeta = {
  label: string
  Icon: LucideIcon
  gradient: string
  darkColor: string
}

export const CATEGORY_META: Record<string, CategoryMeta> = {
  technology:    { label: 'Technology',    Icon: Cpu,        gradient: 'from-blue-600 to-blue-950',       darkColor: '#1e3a8a' },
  business:      { label: 'Business',      Icon: BarChart2,  gradient: 'from-emerald-600 to-emerald-950', darkColor: '#064e3b' },
  politics:      { label: 'Politics',      Icon: Landmark,   gradient: 'from-red-600 to-red-950',         darkColor: '#7f1d1d' },
  science:       { label: 'Science',       Icon: Microscope, gradient: 'from-violet-600 to-violet-950',   darkColor: '#2e1065' },
  sports:        { label: 'Sports',        Icon: Trophy,     gradient: 'from-yellow-500 to-yellow-900',   darkColor: '#713f12' },
  entertainment: { label: 'Entertainment', Icon: Film,       gradient: 'from-pink-600 to-pink-950',       darkColor: '#500724' },
  health:        { label: 'Health',        Icon: Heart,      gradient: 'from-teal-600 to-teal-950',       darkColor: '#042f2e' },
  finance:       { label: 'Finance',       Icon: TrendingUp, gradient: 'from-orange-600 to-orange-950',   darkColor: '#431407' },
  culture:       { label: 'Culture',       Icon: Palette,    gradient: 'from-indigo-600 to-indigo-950',   darkColor: '#1e1b4b' },
  topic:         { label: 'World News',    Icon: Globe,      gradient: 'from-slate-500 to-slate-900',     darkColor: '#0f172a' },
  company:       { label: 'Companies',     Icon: Building2,  gradient: 'from-sky-600 to-sky-950',         darkColor: '#0c4a6e' },
  person:        { label: 'People',        Icon: Users,      gradient: 'from-rose-600 to-rose-950',       darkColor: '#4c0519' },
  trend:         { label: 'Trends',        Icon: Zap,        gradient: 'from-amber-500 to-amber-900',     darkColor: '#451a03' },
  career:        { label: 'Careers',       Icon: Briefcase,  gradient: 'from-lime-600 to-lime-950',       darkColor: '#1a2e05' },
}

export function getCategoryMeta(category: string): CategoryMeta {
  if (CATEGORY_META[category]) return CATEGORY_META[category]
  // Location or custom — capitalise each word
  const label = category.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
  return { label, Icon: MapPin, gradient: 'from-cyan-600 to-cyan-950', darkColor: '#083344' }
}
