import { useEffect, useState } from 'react'
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity,
  TextInput, ActivityIndicator, Alert, Modal
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { interestsAPI } from '@/services/api'

type Interest = { id: string; name: string; type: string }

const TYPES = ['person', 'company', 'trend', 'career', 'topic'] as const
const TYPE_ICONS: Record<string, string> = {
  person: 'person-outline',
  company: 'business-outline',
  trend: 'trending-up-outline',
  career: 'briefcase-outline',
  topic: 'bulb-outline',
}

export default function InterestsScreen() {
  const [interests, setInterests] = useState<Interest[]>([])
  const [loading, setLoading] = useState(true)
  const [modalVisible, setModalVisible] = useState(false)
  const [name, setName] = useState('')
  const [type, setType] = useState<typeof TYPES[number]>('topic')
  const [saving, setSaving] = useState(false)

  useEffect(() => { fetchInterests() }, [])

  async function fetchInterests() {
    setLoading(true)
    try {
      const { data } = await interestsAPI.list()
      setInterests(data)
    } finally {
      setLoading(false)
    }
  }

  async function handleAdd() {
    if (!name.trim()) return
    setSaving(true)
    try {
      const { data } = await interestsAPI.create(name.trim(), type)
      setInterests((prev) => [...prev, data])
      setName('')
      setModalVisible(false)
    } catch {
      Alert.alert('Error', 'Failed to add interest')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(id: string) {
    Alert.alert('Remove interest', 'Are you sure?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove', style: 'destructive',
        onPress: async () => {
          await interestsAPI.delete(id)
          setInterests((prev) => prev.filter((i) => i.id !== id))
        },
      },
    ])
  }

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.header}>My Interests</Text>
        <TouchableOpacity style={styles.addButton} onPress={() => setModalVisible(true)}>
          <Ionicons name="add" size={20} color="#fff" />
        </TouchableOpacity>
      </View>

      {loading ? (
        <ActivityIndicator color="#f97316" style={{ marginTop: 40 }} />
      ) : interests.length === 0 ? (
        <View style={styles.empty}>
          <Ionicons name="bookmark-outline" size={48} color="#444" />
          <Text style={styles.emptyText}>Add interests to personalize your daily brief</Text>
        </View>
      ) : (
        <FlatList
          data={interests}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <View style={styles.chip}>
              <Ionicons name={TYPE_ICONS[item.type] as any} size={16} color="#f97316" />
              <Text style={styles.chipText}>{item.name}</Text>
              <Text style={styles.chipType}>{item.type}</Text>
              <TouchableOpacity onPress={() => handleDelete(item.id)} style={styles.deleteBtn}>
                <Ionicons name="close" size={16} color="#555" />
              </TouchableOpacity>
            </View>
          )}
        />
      )}

      <Modal visible={modalVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modal}>
            <Text style={styles.modalTitle}>Add Interest</Text>

            <TextInput
              style={styles.input}
              placeholder="e.g. OpenAI, Sam Altman, AI regulation..."
              placeholderTextColor="#555"
              value={name}
              onChangeText={setName}
              autoFocus
            />

            <Text style={styles.typeLabel}>Type</Text>
            <View style={styles.typeRow}>
              {TYPES.map((t) => (
                <TouchableOpacity
                  key={t}
                  style={[styles.typeChip, type === t && styles.typeChipActive]}
                  onPress={() => setType(t)}
                >
                  <Text style={[styles.typeChipText, type === t && styles.typeChipTextActive]}>{t}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setModalVisible(false)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.saveBtn} onPress={handleAdd} disabled={saving}>
                {saving ? <ActivityIndicator color="#fff" size="small" /> : <Text style={styles.saveText}>Add</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f0f0f' },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 24, paddingTop: 60, paddingBottom: 16 },
  header: { fontSize: 24, fontWeight: '700', color: '#fff' },
  addButton: { backgroundColor: '#f97316', borderRadius: 10, padding: 8 },
  list: { paddingHorizontal: 24, paddingBottom: 24, gap: 10 },
  empty: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12 },
  emptyText: { color: '#888', textAlign: 'center', fontSize: 15, paddingHorizontal: 40 },
  chip: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#1a1a1a',
    borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, gap: 10,
  },
  chipText: { flex: 1, color: '#fff', fontSize: 15, fontWeight: '500' },
  chipType: { color: '#555', fontSize: 12, textTransform: 'capitalize' },
  deleteBtn: { padding: 4 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
  modal: { backgroundColor: '#1a1a1a', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24 },
  modalTitle: { fontSize: 20, fontWeight: '700', color: '#fff', marginBottom: 16 },
  input: {
    backgroundColor: '#111', color: '#fff', borderRadius: 12,
    paddingHorizontal: 16, paddingVertical: 14, fontSize: 16, marginBottom: 16,
    borderWidth: 1, borderColor: '#2a2a2a',
  },
  typeLabel: { color: '#888', fontSize: 13, marginBottom: 10 },
  typeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 24 },
  typeChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, backgroundColor: '#111', borderWidth: 1, borderColor: '#2a2a2a' },
  typeChipActive: { backgroundColor: '#f97316', borderColor: '#f97316' },
  typeChipText: { color: '#888', fontSize: 13 },
  typeChipTextActive: { color: '#fff', fontWeight: '600' },
  modalActions: { flexDirection: 'row', gap: 12 },
  cancelBtn: { flex: 1, paddingVertical: 14, borderRadius: 12, backgroundColor: '#111', alignItems: 'center' },
  cancelText: { color: '#888', fontSize: 16 },
  saveBtn: { flex: 1, paddingVertical: 14, borderRadius: 12, backgroundColor: '#f97316', alignItems: 'center' },
  saveText: { color: '#fff', fontSize: 16, fontWeight: '600' },
})
