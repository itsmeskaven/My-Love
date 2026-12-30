import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  ensureCoupleContext,
  fetchCoupleMembersPair,
  updateMyOwnProfile,
} from '@/lib/coupleSession';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { Colors } from '@/theme/colors';
import { CoupleMemberProfile } from '@/types/models';
import { compressAndUploadAvatar } from '@/utils/mediaCompressor';

export default function ProfileScreen() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const [coupleId, setCoupleId] = useState('');
  const [userId, setUserId] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [partner, setPartner] = useState<CoupleMemberProfile | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const ctx = await ensureCoupleContext();
        if (!active) return;
        setCoupleId(ctx.couple.id);
        setUserId(ctx.userId);
        setDisplayName(ctx.me.display_name || '');
        setAvatarUrl(ctx.me.avatar_url);
        setPartner(ctx.partner);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Gagal memuat profil.';
        Alert.alert('Profil', msg);
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const handleUploadPhoto = async () => {
    if (!coupleId || !userId || uploadingPhoto) return;
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Izin Galeri Diperlukan', 'Izinkan galeri untuk memilih foto profil.');
      return;
    }

    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 1,
    });
    if (res.canceled || res.assets.length === 0) return;

    setUploadingPhoto(true);
    try {
      const url = await compressAndUploadAvatar(res.assets[0].uri, coupleId, userId);
      await updateMyOwnProfile({
        coupleId,
        userId,
        displayName: displayName.trim() || 'Saya',
        avatarUrl: url,
      });
      setAvatarUrl(url);
      const pair = await fetchCoupleMembersPair(coupleId, userId);
      setPartner(pair.partner);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal mengunggah foto.';
      Alert.alert('Foto Profil', msg);
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSaveName = async () => {
    if (!coupleId || !userId || saving) return;
    setSaving(true);
    try {
      await updateMyOwnProfile({
        coupleId,
        userId,
        displayName,
      });
      Alert.alert('Tersimpan', 'Nama profil berhasil diperbarui.');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan profil.';
      Alert.alert('Gagal', msg);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.card}>
        <View style={styles.avatarCenter}>
          {avatarUrl ? (
            <Image
              source={{ uri: avatarUrl }}
              contentFit="cover"
              style={styles.avatarImg}
            />
          ) : (
            <View style={styles.avatarFallback}>
              <Text style={styles.avatarInitial}>
                {(displayName || 'S').slice(0, 1).toUpperCase()}
              </Text>
            </View>
          )}

          <Pressable
            onPress={handleUploadPhoto}
            disabled={uploadingPhoto}
            style={styles.photoBtn}
          >
            {uploadingPhoto ? (
              <ActivityIndicator size="small" color={Colors.primaryDark} />
            ) : (
              <>
                <Ionicons name="camera" size={16} color={Colors.primaryDark} />
                <Text style={styles.photoBtnText}>
                  {avatarUrl ? 'Ganti Foto Profil' : 'Upload Foto Profil'}
                </Text>
              </>
            )}
          </Pressable>
        </View>

        <Text style={styles.label}>Nama Profil Saya</Text>
        <TextInput
          value={displayName}
          onChangeText={setDisplayName}
          placeholder="Nama profil kamu"
          placeholderTextColor={Colors.textMuted}
          style={styles.input}
        />

        <Pressable
          onPress={handleSaveName}
          disabled={saving}
          style={[styles.saveBtn, saving && styles.disabled]}
        >
          <Text style={styles.saveBtnText}>Simpan Profil</Text>
        </Pressable>
      </View>

      {/* Info Pasangan Terhubung (Otomatis dari Database) */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Pasangan Terhubung</Text>
        {partner ? (
          <View style={styles.partnerRow}>
            {partner.avatar_url ? (
              <Image
                source={{ uri: partner.avatar_url }}
                contentFit="cover"
                style={styles.partnerAvatar}
              />
            ) : (
              <View style={styles.partnerFallback}>
                <Text style={styles.partnerInitial}>
                  {(partner.display_name || 'P').slice(0, 1).toUpperCase()}
                </Text>
              </View>
            )}
            <View style={styles.partnerCol}>
              <Text style={styles.partnerName}>
                {partner.display_name || 'Pasangan'}
              </Text>
              <Text style={styles.partnerSub}>Terhubung otomatis di aplikasi</Text>
            </View>
          </View>
        ) : (
          <Text style={styles.waitingText}>
            Menunggu akun pasangan login ke aplikasi My Love...
          </Text>
        )}

        {isSupabaseConfigured && (
          <Pressable
            onPress={() => void supabase.auth.signOut()}
            style={styles.logoutBtn}
          >
            <Ionicons name="log-out-outline" size={18} color={Colors.error} />
            <Text style={styles.logoutText}>Keluar Akun (Logout)</Text>
          </Pressable>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  center: {
    flex: 1,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: { padding: 16, gap: 16, paddingBottom: 36 },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: 22,
    padding: 20,
    borderWidth: 1,
    borderColor: Colors.border,
    shadowColor: Colors.shadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.14,
    shadowRadius: 10,
    elevation: 2,
  },
  avatarCenter: { alignItems: 'center', marginBottom: 14, gap: 10 },
  avatarImg: {
    width: 88,
    height: 88,
    borderRadius: 44,
    borderWidth: 2,
    borderColor: Colors.secondary,
  },
  avatarFallback: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: Colors.primaryLight,
    borderWidth: 2,
    borderColor: Colors.secondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: { fontSize: 34, fontWeight: '800', color: Colors.primaryDark },
  photoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.primaryLight,
    borderWidth: 1,
    borderColor: Colors.secondary,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 99,
  },
  photoBtnText: { fontSize: 13, fontWeight: '700', color: Colors.primaryDark },
  label: { fontSize: 12, fontWeight: '600', color: Colors.textMuted, marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceMuted,
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 15,
    color: Colors.text,
  },
  saveBtn: {
    marginTop: 14,
    backgroundColor: Colors.primary,
    paddingVertical: 13,
    borderRadius: 14,
    alignItems: 'center',
  },
  saveBtnText: { color: Colors.white, fontWeight: '700', fontSize: 14 },
  disabled: { opacity: 0.55 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: Colors.text, marginBottom: 12 },
  partnerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  partnerAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: Colors.secondary,
  },
  partnerFallback: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  partnerInitial: { fontSize: 19, fontWeight: '700', color: Colors.primaryDark },
  partnerCol: { flex: 1 },
  partnerName: { fontSize: 16, fontWeight: '700', color: Colors.text },
  partnerSub: { fontSize: 12, color: Colors.textMuted, marginTop: 2 },
  waitingText: { fontSize: 13, color: Colors.textMuted },
  logoutBtn: {
    marginTop: 18,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  logoutText: { color: Colors.error, fontWeight: '700', fontSize: 14 },
});
