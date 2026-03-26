import { useEffect, useState } from 'react'
import {
  View, Text, StyleSheet, TouchableOpacity,
  TextInput, Alert, ActivityIndicator, ScrollView
} from 'react-native'
import { useAuth } from '@/context/AuthContext'
import { usersAPI } from '@/services/api'

const TIMEZONES = [
  'UTC', 'America/New_York', 'America/Chicago', 'America/Denver',
  'America/Los_Angeles', 'Europe/London', 'Europe/Paris', 'Asia/Tokyo',
  'Asia/Dubai', 'Australia/Sydney', 'Africa/Lagos',
]

export default function SettingsScreen() {
  const { user, logout, refreshUser } = useAuth()
  const [deliveryTime, setDeliveryTime] = useState(user?.delivery_time ?? '07:00')
  const [timezone, setTimezone] = useState(user?.timezone ?? 'UTC')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (user) {
      setDeliveryTime(user.delivery_time)
      setTimezone(user.timezone)
    }
  }, [user])

  async function handleSave() {
    setSaving(true)
    try {
      await usersAPI.updateSettings({ delivery_time: deliveryTime, timezone })
      await refreshUser()
      Alert.alert('Saved', 'Your delivery preferences have been updated')
    } catch {
      Alert.alert('Error', 'Failed to save settings')
    } finally {
      setSaving(false)
    }
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.header}>Settings</Text>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Account</Text>
        <View style={styles.infoRow}>
          <Text style={styles.label}>Name</Text>
          <Text style={styles.value}>{user?.name}</Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.label}>Email</Text>
          <Text style={styles.value}>{user?.email}</Text>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Morning Delivery</Text>

        <Text style={styles.fieldLabel}>Delivery Time (HH:MM)</Text>
        <TextInput
          style={styles.input}
          value={deliveryTime}
          onChangeText={setDeliveryTime}
          placeholder="07:00"
          placeholderTextColor="#555"
          keyboardType="numbers-and-punctuation"
        />

        <Text style={styles.fieldLabel}>Timezone</Text>
        <View style={styles.timezoneList}>
          {TIMEZONES.map((tz) => (
            <TouchableOpacity
              key={tz}
              style={[styles.tzChip, timezone === tz && styles.tzChipActive]}
              onPress={() => setTimezone(tz)}
            >
              <Text style={[styles.tzText, timezone === tz && styles.tzTextActive]}>{tz}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <TouchableOpacity style={styles.saveButton} onPress={handleSave} disabled={saving}>
          {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveButtonText}>Save Changes</Text>}
        </TouchableOpacity>
      </View>

      <TouchableOpacity style={styles.logoutButton} onPress={logout}>
        <Text style={styles.logoutText}>Sign Out</Text>
      </TouchableOpacity>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f0f0f' },
  content: { padding: 24, paddingTop: 60, paddingBottom: 40 },
  header: { fontSize: 24, fontWeight: '700', color: '#fff', marginBottom: 32 },
  section: { marginBottom: 32 },
  sectionTitle: { fontSize: 13, fontWeight: '600', color: '#888', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 12 },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: '#1a1a1a' },
  label: { color: '#888', fontSize: 15 },
  value: { color: '#fff', fontSize: 15 },
  fieldLabel: { color: '#888', fontSize: 13, marginBottom: 8, marginTop: 16 },
  input: {
    backgroundColor: '#1a1a1a', color: '#fff', borderRadius: 12,
    paddingHorizontal: 16, paddingVertical: 14, fontSize: 16,
    borderWidth: 1, borderColor: '#2a2a2a',
  },
  timezoneList: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  tzChip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20, backgroundColor: '#1a1a1a', borderWidth: 1, borderColor: '#2a2a2a' },
  tzChipActive: { backgroundColor: '#f97316', borderColor: '#f97316' },
  tzText: { color: '#888', fontSize: 12 },
  tzTextActive: { color: '#fff', fontWeight: '600' },
  saveButton: { backgroundColor: '#f97316', borderRadius: 12, paddingVertical: 16, alignItems: 'center', marginTop: 24 },
  saveButtonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  logoutButton: { backgroundColor: '#1a1a1a', borderRadius: 12, paddingVertical: 16, alignItems: 'center', borderWidth: 1, borderColor: '#2a2a2a' },
  logoutText: { color: '#ff4444', fontSize: 16, fontWeight: '500' },
})
