import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { getOrCreateCoupleStats, loadLocalProfile } from '@/lib/coupleSession';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { Colors } from '@/theme/colors';
import { CoupleEvent, CoupleStats, EventCategory } from '@/types/models';

const CATEGORIES: { value: EventCategory; label: string }[] = [
  { value: 'DATE', label: 'Kencan' },
  { value: 'ANNIVERSARY', label: 'Anniversary' },
  { value: 'REMINDER', label: 'Pengingat' },
  { value: 'OTHER', label: 'Lainnya' },
];

export default function CalendarScreen() {
  const [couple, setCouple] = useState<CoupleStats | null>(null);
  const [coupleCode, setCoupleCode] = useState('MYLOVE');
  const [events, setEvents] = useState<CoupleEvent[]>([]);
  const [loading, setLoading] = useState(true);

  const [showModal, setShowModal] = useState(false);
  const [title, setTitle] = useState('');
  const [eventDate, setEventDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [eventTime, setEventTime] = useState('19:00');
  const [category, setCategory] = useState<EventCategory>('DATE');
  const [note, setNote] = useState('');

  useFocusEffect(
    useCallback(() => {
      loadLocalProfile().then((p) => setCoupleCode(p.coupleCode));
    }, [])
  );

  const fetchEvents = useCallback(async (coupleId: string) => {
    const { data, error } = await supabase
      .from('couple_events')
      .select('*')
      .eq('couple_id', coupleId)
      .order('event_date', { ascending: true });
    if (!error && data) {
      setEvents(data as CoupleEvent[]);
    }
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    let active = true;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    (async () => {
      setLoading(true);
      try {
        const stats = await getOrCreateCoupleStats(coupleCode);
        if (!active) return;
        setCouple(stats);
        await fetchEvents(stats.id);

        channel = supabase
          .channel(`events-${stats.id}`)
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'couple_events',
              filter: `couple_id=eq.${stats.id}`,
            },
            () => {
              void fetchEvents(stats.id);
            }
          )
          .subscribe();
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Gagal memuat jadwal.';
        Alert.alert('Kalender', msg);
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
      if (channel) supabase.removeChannel(channel);
    };
  }, [coupleCode, fetchEvents]);

  const handleSaveEvent = async () => {
    if (!title.trim() || !eventDate.trim() || !couple) return;
    const { error } = await supabase.from('couple_events').insert({
      couple_id: couple.id,
      title: title.trim(),
      event_date: eventDate.trim(),
      event_time: eventTime.trim() || null,
      category,
      note: note.trim() || null,
    });

    if (error) {
      Alert.alert('Gagal Menyimpan', error.message);
      return;
    }
    setTitle('');
    setNote('');
    setShowModal(false);
    await fetchEvents(couple.id);
  };

  return (
    <View style={styles.screen}>
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={Colors.primary} />
        </View>
      ) : (
        <FlatList
          data={events}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <View style={styles.emptyCard}>
              <Ionicons name="calendar-outline" size={34} color={Colors.primary} />
              <Text style={styles.emptyTitle}>Belum ada jadwal berdua</Text>
              <Text style={styles.emptySub}>
                Catat tanggal anniversary, rencana jalan, atau pengingat manis.
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <View style={styles.card}>
              <View style={styles.datePill}>
                <Text style={styles.dateText}>{item.event_date}</Text>
                {item.event_time ? (
                  <Text style={styles.timeText}>{item.event_time}</Text>
                ) : null}
              </View>
              <View style={styles.cardBody}>
                <Text style={styles.catLabel}>
                  {CATEGORIES.find((c) => c.value === item.category)?.label ?? item.category}
                </Text>
                <Text style={styles.eventTitle}>{item.title}</Text>
                {item.note ? <Text style={styles.noteText}>{item.note}</Text> : null}
              </View>
            </View>
          )}
        />
      )}

      <Pressable style={styles.fab} onPress={() => setShowModal(true)}>
        <Ionicons name="add" size={26} color={Colors.white} />
      </Pressable>

      <Modal visible={showModal} transparent animationType="fade">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Tambah Jadwal Pasangan</Text>
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder="Nama acara (contoh: Dinner Anniversary)"
              placeholderTextColor={Colors.textMuted}
              style={styles.input}
            />
            <TextInput
              value={eventDate}
              onChangeText={setEventDate}
              placeholder="Tanggal (YYYY-MM-DD)"
              placeholderTextColor={Colors.textMuted}
              style={styles.input}
            />
            <TextInput
              value={eventTime}
              onChangeText={setEventTime}
              placeholder="Jam (contoh: 19:00)"
              placeholderTextColor={Colors.textMuted}
              style={styles.input}
            />
            <View style={styles.catRow}>
              {CATEGORIES.map((c) => (
                <Pressable
                  key={c.value}
                  onPress={() => setCategory(c.value)}
                  style={[styles.catChip, category === c.value && styles.catChipActive]}
                >
                  <Text
                    style={[
                      styles.catChipText,
                      category === c.value && styles.catChipTextActive,
                    ]}
                  >
                    {c.label}
                  </Text>
                </Pressable>
              ))}
            </View>
            <TextInput
              value={note}
              onChangeText={setNote}
              placeholder="Catatan tambahan (opsional)"
              placeholderTextColor={Colors.textMuted}
              style={styles.input}
            />
            <View style={styles.modalRow}>
              <Pressable onPress={() => setShowModal(false)} style={styles.cancelBtn}>
                <Text style={styles.cancelText}>Batal</Text>
              </Pressable>
              <Pressable onPress={handleSaveEvent} style={styles.saveBtn}>
                <Text style={styles.saveText}>Simpan</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  listContent: { padding: 16, gap: 12, paddingBottom: 92 },
  emptyCard: {
    backgroundColor: Colors.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 28,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: Colors.text },
  emptySub: { fontSize: 13, color: Colors.textMuted, textAlign: 'center' },
  card: {
    flexDirection: 'row',
    backgroundColor: Colors.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 16,
    gap: 14,
    shadowColor: Colors.shadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.14,
    shadowRadius: 10,
    elevation: 2,
  },
  datePill: {
    backgroundColor: Colors.primaryLight,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateText: { fontSize: 12, fontWeight: '700', color: Colors.primaryDark },
  timeText: { fontSize: 11, color: Colors.primary, marginTop: 2, fontWeight: '600' },
  cardBody: { flex: 1, justifyContent: 'center' },
  catLabel: { fontSize: 11, fontWeight: '700', color: Colors.primary },
  eventTitle: { fontSize: 15, fontWeight: '700', color: Colors.text, marginTop: 2 },
  noteText: { fontSize: 12, color: Colors.textMuted, marginTop: 4 },
  fab: {
    position: 'absolute',
    right: 18,
    bottom: 20,
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
  },
  modalBg: {
    flex: 1,
    backgroundColor: 'rgba(59,43,46,0.38)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: Colors.surface,
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 10,
  },
  modalTitle: { fontSize: 16, fontWeight: '700', color: Colors.text, marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceMuted,
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 10,
    fontSize: 14,
    color: Colors.text,
  },
  catRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  catChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  catChipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  catChipText: { fontSize: 12, fontWeight: '600', color: Colors.textMuted },
  catChipTextActive: { color: Colors.white },
  modalRow: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 8 },
  cancelBtn: { paddingHorizontal: 14, paddingVertical: 9 },
  cancelText: { color: Colors.textMuted, fontWeight: '600' },
  saveBtn: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 12,
  },
  saveText: { color: Colors.white, fontWeight: '700' },
});
