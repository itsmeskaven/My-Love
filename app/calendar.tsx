import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { getOrCreateCoupleStats, loadLocalProfile } from '@/lib/coupleSession';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { Colors } from '@/theme/colors';
import { CoupleEvent, CoupleStats, EventCategory } from '@/types/models';

const MONTH_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const WEEKDAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

const CATEGORIES: { value: EventCategory; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { value: 'DATE', label: 'Kencan', icon: 'heart' },
  { value: 'ANNIVERSARY', label: 'Anniversary', icon: 'sparkles' },
  { value: 'REMINDER', label: 'Pengingat', icon: 'notifications' },
  { value: 'OTHER', label: 'Lainnya', icon: 'bookmark' },
];

function toIsoDate(year: number, monthIndex: number, day: number): string {
  const m = String(monthIndex + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

export default function CalendarScreen() {
  const now = new Date();
  const todayIso = toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());

  const [couple, setCouple] = useState<CoupleStats | null>(null);
  const [events, setEvents] = useState<CoupleEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth());
  const [selectedDate, setSelectedDate] = useState<string | null>(todayIso);

  // Modal Tambah Jadwal
  const [showModal, setShowModal] = useState(false);
  const [title, setTitle] = useState('');
  const [dateInput, setDateInput] = useState(todayIso);
  const [timeInput, setTimeInput] = useState('19:00');
  const [category, setCategory] = useState<EventCategory>('DATE');
  const [note, setNote] = useState('');

  const fetchEvents = useCallback(async (coupleId: string) => {
    const { data, error } = await supabase
      .from('couple_events')
      .select('*')
      .eq('couple_id', coupleId)
      .order('event_date', { ascending: true })
      .order('event_time', { ascending: true });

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
        const profile = await loadLocalProfile();
        const stats = await getOrCreateCoupleStats(profile.coupleCode);
        if (!active) return;
        setCouple(stats);
        await fetchEvents(stats.id);

        channel = supabase
          .channel(`calendar-room-${stats.id}`)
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
        const msg = err instanceof Error ? err.message : 'Gagal memuat kalender.';
        Alert.alert('Kalender', msg);
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
      if (channel) supabase.removeChannel(channel);
    };
  }, [fetchEvents]);

  const eventsByDate = useMemo(() => {
    const map: Record<string, CoupleEvent[]> = {};
    for (const ev of events) {
      if (!map[ev.event_date]) map[ev.event_date] = [];
      map[ev.event_date].push(ev);
    }
    return map;
  }, [events]);

  // Sel kalender bulanan (kosong awal + tanggal 1..N)
  const calendarCells = useMemo(() => {
    const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: (number | null)[] = Array(firstWeekday).fill(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(d);
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [viewYear, viewMonth]);

  const monthPrefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}`;

  const visibleEvents = useMemo(() => {
    if (selectedDate) {
      return eventsByDate[selectedDate] ?? [];
    }
    return events.filter((e) => e.event_date.startsWith(monthPrefix));
  }, [events, eventsByDate, selectedDate, monthPrefix]);

  const changeMonth = (delta: number) => {
    const d = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
    setSelectedDate(null);
  };

  const openNewEventModal = () => {
    setTitle('');
    setDateInput(selectedDate ?? toIsoDate(viewYear, viewMonth, 1));
    setTimeInput('19:00');
    setCategory('DATE');
    setNote('');
    setShowModal(true);
  };

  const handleCreateEvent = async () => {
    if (!title.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(dateInput.trim()) || !couple || saving) {
      Alert.alert(
        'Input Belum Valid',
        'Isi judul jadwal dan tanggal dengan format YYYY-MM-DD.'
      );
      return;
    }

    setSaving(true);
    try {
      const { error } = await supabase.from('couple_events').insert({
        couple_id: couple.id,
        title: title.trim(),
        event_date: dateInput.trim(),
        event_time: timeInput.trim() || null,
        category,
        note: note.trim() || null,
      });
      if (error) throw error;

      setShowModal(false);
      setSelectedDate(dateInput.trim());
      await fetchEvents(couple.id);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan jadwal.';
      Alert.alert('Gagal', msg);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteEvent = (item: CoupleEvent) => {
    Alert.alert('Hapus Jadwal?', `Hapus "${item.title}" dari kalender pasangan?`, [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus',
        style: 'destructive',
        onPress: async () => {
          await supabase.from('couple_events').delete().eq('id', item.id);
          if (couple) await fetchEvents(couple.id);
        },
      },
    ]);
  };

  return (
    <View style={styles.screen}>
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={Colors.primary} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          {/* Kartu Kalender Bulanan */}
          <View style={styles.calendarCard}>
            <View style={styles.monthHeader}>
              <Pressable onPress={() => changeMonth(-1)} style={styles.navArrow}>
                <Ionicons name="chevron-back" size={20} color={Colors.primary} />
              </Pressable>
              <Text style={styles.monthTitle}>
                {MONTH_NAMES[viewMonth]} {viewYear}
              </Text>
              <Pressable onPress={() => changeMonth(1)} style={styles.navArrow}>
                <Ionicons name="chevron-forward" size={20} color={Colors.primary} />
              </Pressable>
            </View>

            <View style={styles.weekRow}>
              {WEEKDAYS.map((w) => (
                <Text key={w} style={styles.weekdayLabel}>
                  {w}
                </Text>
              ))}
            </View>

            <View style={styles.daysGrid}>
              {calendarCells.map((day, idx) => {
                if (!day) {
                  return <View key={`empty-${idx}`} style={styles.dayCell} />;
                }
                const iso = toIsoDate(viewYear, viewMonth, day);
                const hasEvent = Boolean(eventsByDate[iso]?.length);
                const isSelected = selectedDate === iso;
                const isToday = todayIso === iso;

                return (
                  <Pressable
                    key={iso}
                    onPress={() => setSelectedDate(isSelected ? null : iso)}
                    style={[
                      styles.dayCell,
                      isToday && styles.dayToday,
                      isSelected && styles.daySelected,
                    ]}
                  >
                    <Text
                      style={[
                        styles.dayNum,
                        isToday && styles.dayNumToday,
                        isSelected && styles.dayNumSelected,
                      ]}
                    >
                      {day}
                    </Text>
                    {hasEvent && (
                      <View
                        style={[
                          styles.eventDot,
                          isSelected && styles.eventDotSelected,
                        ]}
                      />
                    )}
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Header Jadwal & Filter */}
          <View style={styles.listHeader}>
            <View>
              <Text style={styles.sectionTitle}>
                {selectedDate ? `Jadwal ${selectedDate}` : `Semua Jadwal Bulan Ini`}
              </Text>
              {selectedDate && (
                <Pressable onPress={() => setSelectedDate(null)}>
                  <Text style={styles.showAllLink}>Lihat semua jadwal bulan ini</Text>
                </Pressable>
              )}
            </View>

            <Pressable onPress={openNewEventModal} style={styles.addBtn}>
              <Ionicons name="add" size={18} color={Colors.white} />
              <Text style={styles.addBtnText}>Jadwal Baru</Text>
            </Pressable>
          </View>

          {visibleEvents.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons name="calendar-clear-outline" size={34} color={Colors.primary} />
              <Text style={styles.emptyTitle}>Tidak ada jadwal</Text>
              <Text style={styles.emptySub}>
                Ketuk &quot;Jadwal Baru&quot; untuk menambahkan kencan, anniversary, atau pengingat.
              </Text>
            </View>
          ) : (
            visibleEvents.map((ev) => {
              const catMeta =
                CATEGORIES.find((c) => c.value === ev.category) ?? CATEGORIES[0];
              return (
                <View key={ev.id} style={styles.eventCard}>
                  <View style={styles.eventIconBox}>
                    <Ionicons name={catMeta.icon} size={20} color={Colors.primary} />
                  </View>

                  <View style={styles.eventBody}>
                    <View style={styles.eventMetaRow}>
                      <Text style={styles.eventCategory}>{catMeta.label}</Text>
                      <Text style={styles.eventDateText}>
                        {ev.event_date}
                        {ev.event_time ? ` · ${ev.event_time}` : ''}
                      </Text>
                    </View>
                    <Text style={styles.eventTitle}>{ev.title}</Text>
                    {ev.note ? <Text style={styles.eventNote}>{ev.note}</Text> : null}
                  </View>

                  <Pressable
                    onPress={() => handleDeleteEvent(ev)}
                    hitSlop={8}
                    style={styles.deleteBtn}
                  >
                    <Ionicons name="trash-outline" size={18} color={Colors.error} />
                  </Pressable>
                </View>
              );
            })
          )}
        </ScrollView>
      )}

      {/* Modal Tambah Jadwal */}
      <Modal
        visible={showModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowModal(false)}
      >
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Buat Jadwal Pasangan</Text>

            <Text style={styles.label}>Judul Acara</Text>
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder="Contoh: Dinner Anniversary"
              placeholderTextColor={Colors.textMuted}
              style={styles.input}
            />

            <View style={styles.rowInputs}>
              <View style={styles.halfCol}>
                <Text style={styles.label}>Tanggal (YYYY-MM-DD)</Text>
                <TextInput
                  value={dateInput}
                  onChangeText={setDateInput}
                  placeholder="2026-12-31"
                  placeholderTextColor={Colors.textMuted}
                  style={styles.input}
                />
              </View>
              <View style={styles.halfCol}>
                <Text style={styles.label}>Jam</Text>
                <TextInput
                  value={timeInput}
                  onChangeText={setTimeInput}
                  placeholder="19:00"
                  placeholderTextColor={Colors.textMuted}
                  style={styles.input}
                />
              </View>
            </View>

            <Text style={styles.label}>Kategori</Text>
            <View style={styles.catRow}>
              {CATEGORIES.map((c) => {
                const active = category === c.value;
                return (
                  <Pressable
                    key={c.value}
                    onPress={() => setCategory(c.value)}
                    style={[styles.catChip, active && styles.catChipActive]}
                  >
                    <Text style={[styles.catChipText, active && styles.catChipTextActive]}>
                      {c.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={styles.label}>Catatan</Text>
            <TextInput
              value={note}
              onChangeText={setNote}
              placeholder="Tempat / dresscode / pengingat manis..."
              placeholderTextColor={Colors.textMuted}
              multiline
              style={[styles.input, styles.noteInput]}
            />

            <View style={styles.modalActions}>
              <Pressable onPress={() => setShowModal(false)} style={styles.cancelBtn}>
                <Text style={styles.cancelText}>Batal</Text>
              </Pressable>
              <Pressable
                onPress={handleCreateEvent}
                disabled={saving}
                style={styles.saveBtn}
              >
                <Text style={styles.saveText}>Simpan Jadwal</Text>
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
  content: { padding: 16, gap: 14, paddingBottom: 36 },
  calendarCard: {
    backgroundColor: Colors.surface,
    borderRadius: 22,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    shadowColor: Colors.shadow,
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 3,
  },
  monthHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  navArrow: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthTitle: { fontSize: 16, fontWeight: '800', color: Colors.text },
  weekRow: { flexDirection: 'row', marginBottom: 6 },
  weekdayLabel: {
    width: '14.28%',
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textMuted,
  },
  daysGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  dayCell: {
    width: '14.28%',
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
  },
  dayToday: {
    backgroundColor: Colors.primaryLight,
  },
  daySelected: {
    backgroundColor: Colors.primary,
  },
  dayNum: { fontSize: 13.5, fontWeight: '600', color: Colors.text },
  dayNumToday: { color: Colors.primaryDark, fontWeight: '800' },
  dayNumSelected: { color: Colors.white, fontWeight: '800' },
  eventDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: Colors.primary,
    marginTop: 3,
  },
  eventDotSelected: { backgroundColor: Colors.white },
  listHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  sectionTitle: { fontSize: 15.5, fontWeight: '700', color: Colors.text },
  showAllLink: { fontSize: 12, color: Colors.primary, fontWeight: '600', marginTop: 2 },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.primary,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 99,
  },
  addBtnText: { color: Colors.white, fontWeight: '700', fontSize: 12 },
  emptyCard: {
    backgroundColor: Colors.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 26,
    alignItems: 'center',
    gap: 7,
  },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: Colors.text },
  emptySub: { fontSize: 12.5, color: Colors.textMuted, textAlign: 'center', lineHeight: 18 },
  eventCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: 18,
    padding: 15,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 12,
    shadowColor: Colors.shadow,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 2,
  },
  eventIconBox: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: Colors.primaryLight,
    borderWidth: 1,
    borderColor: Colors.secondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eventBody: { flex: 1 },
  eventMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  eventCategory: { fontSize: 11, fontWeight: '700', color: Colors.primary },
  eventDateText: { fontSize: 11, color: Colors.textMuted, fontWeight: '600' },
  eventTitle: { fontSize: 15, fontWeight: '700', color: Colors.text, marginTop: 2 },
  eventNote: { fontSize: 12.5, color: Colors.textMuted, marginTop: 3 },
  deleteBtn: { padding: 6 },
  modalBg: {
    flex: 1,
    backgroundColor: 'rgba(59,43,46,0.4)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: Colors.surface,
    borderRadius: 22,
    padding: 20,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  modalTitle: { fontSize: 16, fontWeight: '700', color: Colors.text, marginBottom: 6 },
  label: { fontSize: 12, fontWeight: '600', color: Colors.textMuted, marginTop: 10, marginBottom: 4 },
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
  noteInput: { minHeight: 64, textAlignVertical: 'top' },
  rowInputs: { flexDirection: 'row', gap: 10 },
  halfCol: { flex: 1 },
  catRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  catChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 99,
    backgroundColor: Colors.surfaceMuted,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  catChipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  catChipText: { fontSize: 12, fontWeight: '600', color: Colors.textMuted },
  catChipTextActive: { color: Colors.white },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 16 },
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
