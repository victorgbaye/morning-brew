import { useEffect, useRef, useState } from 'react'
import {
  View, Text, TouchableOpacity, StyleSheet,
  ActivityIndicator, ScrollView, Alert
} from 'react-native'
import { Audio } from 'expo-av'
import { Ionicons } from '@expo/vector-icons'
import { useConversation } from '@11labs/react'
import { useAuth } from '@/context/AuthContext'
import { podcastsAPI } from '@/services/api'

type Podcast = {
  id: string
  title: string
  audio_url?: string
  status: 'pending' | 'generating' | 'ready' | 'failed'
  generated_at?: string
  articles?: Article[]
}

type Article = {
  id: string
  title: string
  url: string
  source?: string
  snippet?: string
}

export default function HomeScreen() {
  const { user } = useAuth()
  const [podcast, setPodcast] = useState<Podcast | null>(null)
  const [loading, setLoading] = useState(true)
  const [generating, setGenerating] = useState(false)
  const [isPlaying, setIsPlaying] = useState(false)
  const [agentActive, setAgentActive] = useState(false)
  const soundRef = useRef<Audio.Sound | null>(null)

  const conversation = useConversation({
    onConnect: () => setAgentActive(true),
    onDisconnect: () => setAgentActive(false),
    onError: (e) => Alert.alert('Agent error', String(e)),
  })

  useEffect(() => {
    fetchToday()
  }, [])

  async function fetchToday() {
    setLoading(true)
    try {
      const { data } = await podcastsAPI.today()
      setPodcast(data)
    } finally {
      setLoading(false)
    }
  }

  async function handleGenerate() {
    setGenerating(true)
    try {
      await podcastsAPI.generate()
      // Poll for completion
      const poll = setInterval(async () => {
        const { data } = await podcastsAPI.today()
        if (data?.status === 'ready' || data?.status === 'failed') {
          clearInterval(poll)
          setPodcast(data)
          setGenerating(false)
        }
      }, 3000)
    } catch {
      setGenerating(false)
    }
  }

  async function handlePlayPause() {
    if (!podcast?.audio_url) return

    if (soundRef.current) {
      if (isPlaying) {
        await soundRef.current.pauseAsync()
        setIsPlaying(false)
      } else {
        await soundRef.current.playAsync()
        setIsPlaying(true)
      }
      return
    }

    const { sound } = await Audio.Sound.createAsync(
      { uri: podcast.audio_url },
      { shouldPlay: true }
    )
    soundRef.current = sound
    setIsPlaying(true)
    sound.setOnPlaybackStatusUpdate((status) => {
      if (status.isLoaded && status.didJustFinish) {
        setIsPlaying(false)
      }
    })
  }

  async function handleVoiceChat() {
    if (agentActive) {
      await conversation.endSession()
      return
    }
    try {
      const { data } = await podcastsAPI.agentToken()
      await conversation.startSession({ signedUrl: data.signed_url })
    } catch (e) {
      Alert.alert('Could not start voice chat', String(e))
    }
  }

  if (loading) {
    return <View style={styles.center}><ActivityIndicator color="#f97316" size="large" /></View>
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.greeting}>Good morning, {user?.name?.split(' ')[0]} 👋</Text>

      {!podcast || podcast.status === 'failed' ? (
        <View style={styles.emptyCard}>
          <Ionicons name="headset-outline" size={48} color="#444" />
          <Text style={styles.emptyTitle}>No brief yet today</Text>
          <Text style={styles.emptySubtitle}>Generate your personalized news podcast</Text>
          <TouchableOpacity style={styles.generateButton} onPress={handleGenerate} disabled={generating}>
            {generating
              ? <ActivityIndicator color="#fff" />
              : <Text style={styles.generateButtonText}>Generate Brief</Text>}
          </TouchableOpacity>
        </View>
      ) : podcast.status === 'generating' ? (
        <View style={styles.generatingCard}>
          <ActivityIndicator color="#f97316" size="large" />
          <Text style={styles.generatingText}>Searching the web and crafting your brief...</Text>
        </View>
      ) : (
        <View>
          <View style={styles.playerCard}>
            <Text style={styles.podcastTitle}>{podcast.title}</Text>
            <Text style={styles.podcastMeta}>
              {podcast.generated_at ? new Date(podcast.generated_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
            </Text>

            <View style={styles.controls}>
              <TouchableOpacity style={styles.playButton} onPress={handlePlayPause}>
                <Ionicons name={isPlaying ? 'pause' : 'play'} size={32} color="#fff" />
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={[styles.voiceButton, agentActive && styles.voiceButtonActive]}
              onPress={handleVoiceChat}
            >
              <Ionicons name={agentActive ? 'mic' : 'mic-outline'} size={20} color={agentActive ? '#f97316' : '#888'} />
              <Text style={[styles.voiceButtonText, agentActive && styles.voiceButtonTextActive]}>
                {agentActive ? 'Listening... (tap to stop)' : 'Ask about the news'}
              </Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity style={styles.refreshButton} onPress={handleGenerate} disabled={generating}>
            <Ionicons name="refresh-outline" size={16} color="#888" />
            <Text style={styles.refreshText}>Regenerate brief</Text>
          </TouchableOpacity>
        </View>
      )}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f0f0f' },
  content: { padding: 24, paddingTop: 60 },
  center: { flex: 1, backgroundColor: '#0f0f0f', justifyContent: 'center', alignItems: 'center' },
  greeting: { fontSize: 24, fontWeight: '700', color: '#fff', marginBottom: 24 },
  emptyCard: {
    backgroundColor: '#1a1a1a', borderRadius: 20, padding: 40,
    alignItems: 'center', gap: 12,
  },
  emptyTitle: { fontSize: 20, fontWeight: '600', color: '#fff' },
  emptySubtitle: { fontSize: 14, color: '#888', textAlign: 'center' },
  generateButton: {
    backgroundColor: '#f97316', borderRadius: 12,
    paddingVertical: 14, paddingHorizontal: 32, marginTop: 8,
  },
  generateButtonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  generatingCard: {
    backgroundColor: '#1a1a1a', borderRadius: 20, padding: 40,
    alignItems: 'center', gap: 16,
  },
  generatingText: { fontSize: 16, color: '#888', textAlign: 'center' },
  playerCard: { backgroundColor: '#1a1a1a', borderRadius: 20, padding: 24 },
  podcastTitle: { fontSize: 20, fontWeight: '700', color: '#fff', marginBottom: 4 },
  podcastMeta: { fontSize: 13, color: '#888', marginBottom: 24 },
  controls: { alignItems: 'center', marginBottom: 24 },
  playButton: {
    width: 72, height: 72, borderRadius: 36,
    backgroundColor: '#f97316', justifyContent: 'center', alignItems: 'center',
  },
  voiceButton: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#111', borderRadius: 12, paddingVertical: 14, gap: 8,
    borderWidth: 1, borderColor: '#2a2a2a',
  },
  voiceButtonActive: { borderColor: '#f97316' },
  voiceButtonText: { color: '#888', fontSize: 15, fontWeight: '500' },
  voiceButtonTextActive: { color: '#f97316' },
  refreshButton: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 6, marginTop: 16, paddingVertical: 12,
  },
  refreshText: { color: '#888', fontSize: 14 },
})
