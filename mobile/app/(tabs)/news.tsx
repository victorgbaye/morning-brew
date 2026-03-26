import { useEffect, useState } from 'react'
import {
  View, Text, StyleSheet, FlatList,
  TouchableOpacity, ActivityIndicator, Linking
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { podcastsAPI } from '@/services/api'

type Article = {
  id: string
  title: string
  url: string
  source?: string
  snippet?: string
  interest_id?: string
}

export default function NewsScreen() {
  const [articles, setArticles] = useState<Article[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetchArticles()
  }, [])

  async function fetchArticles() {
    setLoading(true)
    try {
      const { data: podcast } = await podcastsAPI.today()
      if (podcast?.id) {
        const { data } = await podcastsAPI.articles(podcast.id)
        setArticles(data ?? [])
      }
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return <View style={styles.center}><ActivityIndicator color="#f97316" size="large" /></View>
  }

  if (articles.length === 0) {
    return (
      <View style={styles.center}>
        <Ionicons name="newspaper-outline" size={48} color="#444" />
        <Text style={styles.emptyText}>No articles yet — generate today's brief first</Text>
      </View>
    )
  }

  return (
    <View style={styles.container}>
      <Text style={styles.header}>Today's Sources</Text>
      <FlatList
        data={articles}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <TouchableOpacity style={styles.card} onPress={() => Linking.openURL(item.url)}>
            <View style={styles.cardTop}>
              <Text style={styles.source}>{item.source ?? 'Source'}</Text>
              <Ionicons name="open-outline" size={14} color="#888" />
            </View>
            <Text style={styles.title}>{item.title}</Text>
            {item.snippet && <Text style={styles.snippet} numberOfLines={3}>{item.snippet}</Text>}
            <Text style={styles.url} numberOfLines={1}>{item.url}</Text>
          </TouchableOpacity>
        )}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f0f0f' },
  center: { flex: 1, backgroundColor: '#0f0f0f', justifyContent: 'center', alignItems: 'center', padding: 24, gap: 16 },
  header: { fontSize: 24, fontWeight: '700', color: '#fff', paddingHorizontal: 24, paddingTop: 60, paddingBottom: 16 },
  list: { paddingHorizontal: 24, paddingBottom: 24, gap: 12 },
  emptyText: { color: '#888', textAlign: 'center', fontSize: 15 },
  card: { backgroundColor: '#1a1a1a', borderRadius: 16, padding: 16 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  source: { fontSize: 12, fontWeight: '600', color: '#f97316', textTransform: 'uppercase', letterSpacing: 0.5 },
  title: { fontSize: 16, fontWeight: '600', color: '#fff', marginBottom: 6 },
  snippet: { fontSize: 13, color: '#aaa', lineHeight: 20, marginBottom: 8 },
  url: { fontSize: 11, color: '#555' },
})
