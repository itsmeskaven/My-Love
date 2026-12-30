import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import * as Updates from 'expo-updates';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  applyOtaUpdate,
  checkAppUpdate,
  getAutoUpdateEnabled,
  getCurrentAppVersion,
  GITHUB_REPO,
  setAutoUpdateEnabled,
  UpdateCheckStatus,
} from '@/lib/appUpdater';
import { loadLocalProfile, saveLocalProfile } from '@/lib/coupleSession';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { Colors } from '@/theme/colors';

export default function SettingsTabScreen() {
  const currentVersion = getCurrentAppVersion();

  const [autoCheck, setAutoCheck] = useState(true);
  const [checking, setChecking] = useState(false);
  const [applying, setApplying] = useState(false);
  const [updateResult, setUpdateResult] = useState<UpdateCheckStatus | null>(null);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);

  const [myName, setMyName] = useState('');
  const [partnerName, setPartnerName] = useState('');
  const [coupleCode, setCoupleCode] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  useFocusEffect(
    useCallback(() => {
      getAutoUpdateEnabled().then(setAutoCheck);
      loadLocalProfile().then((p) => {
        setMyName(p.myName);
        setPartnerName(p.partnerName);
        setCoupleCode(p.coupleCode);
      });
    }, [])
  );

  const handleToggleAutoCheck = async (value: boolean) => {
    setAutoCheck(value);
    await setAutoUpdateEnabled(value);
  };

  const handleCheckUpdate = async () => {
    setChecking(true);
    setUpdateError(null);
    try {
      const res = await checkAppUpdate();
      setUpdateResult(res);
      setLastCheckedAt(
        new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal memeriksa pembaruan.';
      setUpdateResult(null);
      setUpdateError(msg);
      Alert.alert('Gagal Cek Update', msg);
    } finally {
      setChecking(false);
    }
  };

  const handleInstallUpdate = async () => {
    if (!updateResult) return;
    setApplying(true);
    try {
      if (updateResult.kind === 'ota_available') {
        await applyOtaUpdate();
      } else if (updateResult.kind === 'apk_available') {
        await Linking.openURL(updateResult.downloadUrl);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal membuka link unduhan APK.';
      Alert.alert('Gagal Update', msg);
    } finally {
      setApplying(false);
    }
  };

  const handleSaveProfile = async () => {
    setSavingProfile(true);
    try {
      const saved = await saveLocalProfile({
        coupleCode,
        myName,
        partnerName,
      });
      setCoupleCode(saved.coupleCode);
      setMyName(saved.myName);
      setPartnerName(saved.partnerName);
      Alert.alert('Tersimpan', 'Profil & Kode Pasangan berhasil diperbarui.');
    } finally {
      setSavingProfile(false);
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {/* Kartu Pembaruan Aplikasi */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={styles.iconCircle}>
            <Image
              source={require('../../assets/logo.png')}
              style={styles.brandLogo}
              resizeMode="contain"
            />
          </View>
          <View style={styles.headerTextCol}>
            <Text style={styles.cardTitle}>My Love • Pembaruan Aplikasi</Text>
            <Text style={styles.cardSub}>
              Versi terpasang: v{currentVersion}{' '}
              {Updates.channel ? `(${Updates.channel})` : ''}
            </Text>
          </View>
        </View>

        <View style={styles.switchRow}>
          <View style={styles.switchInfo}>
            <Text style={styles.switchLabel}>Cek Update Otomatis</Text>
            <Text style={styles.switchDesc}>
              Periksa pembaruan baru setiap aplikasi dibuka
            </Text>
          </View>
          <Switch
            value={autoCheck}
            onValueChange={handleToggleAutoCheck}
            trackColor={{ false: Colors.border, true: Colors.secondary }}
            thumbColor={autoCheck ? Colors.primary : '#f4f3f4'}
          />
        </View>

        <Pressable
          onPress={handleCheckUpdate}
          disabled={checking || applying}
          style={[styles.checkBtn, (checking || applying) && styles.btnDisabled]}
        >
          {checking ? (
            <ActivityIndicator size="small" color={Colors.primaryDark} />
          ) : (
            <>
              <Ionicons name="refresh" size={18} color={Colors.primaryDark} />
              <Text style={styles.checkBtnText}>Cek Pembaruan Sekarang</Text>
            </>
          )}
        </Pressable>

        {lastCheckedAt && (
          <Text style={styles.checkedTime}>
            Terakhir dicek pukul {lastCheckedAt} • Repo: {GITHUB_REPO}
          </Text>
        )}

        {updateError && (
          <View style={styles.errorBox}>
            <Ionicons name="warning" size={18} color={Colors.error} />
            <Text style={styles.errorBoxText}>{updateError}</Text>
          </View>
        )}

        {updateResult?.kind === 'up_to_date' && (
          <View style={styles.upToDateBox}>
            <Ionicons name="checkmark-circle" size={18} color="#16A34A" />
            <Text style={styles.upToDateText}>
              Aplikasi sudah menggunakan versi terbaru (v{updateResult.currentVersion}).
            </Text>
          </View>
        )}

        {updateResult?.kind === 'ota_available' && (
          <View style={styles.updateBox}>
            <Text style={styles.updateTitle}>Pembaruan Instan (OTA) Tersedia!</Text>
            <Text style={styles.updateDesc}>
              Update langsung diterapkan tanpa unduh ulang APK.
            </Text>
            <Pressable
              onPress={handleInstallUpdate}
              disabled={applying}
              style={styles.installBtn}
            >
              {applying ? (
                <ActivityIndicator size="small" color={Colors.white} />
              ) : (
                <Text style={styles.installBtnText}>Download & Update Sekarang</Text>
              )}
            </Pressable>
          </View>
        )}

        {updateResult?.kind === 'apk_available' && (
          <View style={styles.updateBox}>
            <Text style={styles.updateTitle}>
              Versi Baru v{updateResult.latestVersion} Tersedia! (Saat ini: v{updateResult.currentVersion})
            </Text>
            <Text style={styles.updateDesc}>
              Unduh & install langsung di atas aplikasi saat ini tanpa perlu hapus/uninstall.
            </Text>
            {updateResult.releaseNotes ? (
              <View style={styles.changelogWrap}>
                <Text style={styles.changelogTitle}>Catatan Rilis (Changelog):</Text>
                <Text style={styles.releaseNotes}>{updateResult.releaseNotes}</Text>
              </View>
            ) : null}
            <Pressable
              onPress={() => void Linking.openURL(updateResult.downloadUrl)}
              disabled={applying}
              style={styles.installBtn}
            >
              <Ionicons name="download" size={18} color={Colors.white} />
              <Text style={styles.installBtnText}>Download & Update Sekarang</Text>
            </Pressable>
          </View>
        )}
      </View>

      {/* Kartu Pengaturan Pasangan */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Profil & Ruang Pasangan</Text>

        <Text style={styles.fieldLabel}>Nama Panggilan Kamu</Text>
        <TextInput
          value={myName}
          onChangeText={setMyName}
          style={styles.input}
          placeholder="Aku"
          placeholderTextColor={Colors.textMuted}
        />

        <Text style={styles.fieldLabel}>Nama Panggilan Pasangan</Text>
        <TextInput
          value={partnerName}
          onChangeText={setPartnerName}
          style={styles.input}
          placeholder="Sayang"
          placeholderTextColor={Colors.textMuted}
        />

        <Text style={styles.fieldLabel}>Kode Pasangan (sama di 2 HP)</Text>
        <TextInput
          value={coupleCode}
          onChangeText={setCoupleCode}
          autoCapitalize="characters"
          style={styles.input}
          placeholder="MYLOVE"
          placeholderTextColor={Colors.textMuted}
        />

        <Pressable
          onPress={handleSaveProfile}
          disabled={savingProfile}
          style={[styles.saveBtn, savingProfile && styles.btnDisabled]}
        >
          <Text style={styles.saveBtnText}>Simpan Profil Pasangan</Text>
        </Pressable>

        {isSupabaseConfigured && (
          <Pressable
            onPress={() => supabase.auth.signOut()}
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
  content: { padding: 16, gap: 16, paddingBottom: 36 },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  brandLogo: { width: 30, height: 30 },
  headerTextCol: { flex: 1 },
  cardTitle: { fontSize: 16, fontWeight: '700', color: Colors.text },
  cardSub: { fontSize: 12, color: Colors.textMuted, marginTop: 2 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: Colors.border,
    marginBottom: 14,
  },
  switchInfo: { flex: 1, marginRight: 12 },
  switchLabel: { fontSize: 14, fontWeight: '600', color: Colors.text },
  switchDesc: { fontSize: 12, color: Colors.textMuted, marginTop: 2 },
  checkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.primaryLight,
    paddingVertical: 12,
    borderRadius: 14,
  },
  checkBtnText: { fontSize: 14, fontWeight: '700', color: Colors.primaryDark },
  checkedTime: {
    marginTop: 8,
    fontSize: 11,
    color: Colors.textMuted,
    textAlign: 'center',
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginTop: 12,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    padding: 12,
    borderRadius: 12,
  },
  errorBoxText: { flex: 1, fontSize: 12, color: Colors.error, fontWeight: '600', lineHeight: 17 },
  upToDateBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
    backgroundColor: '#F0FDF4',
    padding: 11,
    borderRadius: 12,
  },
  upToDateText: { flex: 1, fontSize: 13, color: '#166534', fontWeight: '600' },
  updateBox: {
    marginTop: 14,
    backgroundColor: Colors.surfaceMuted,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.secondary,
  },
  updateTitle: { fontSize: 15, fontWeight: '700', color: Colors.primaryDark },
  updateDesc: { fontSize: 12, color: Colors.textMuted, marginTop: 4, lineHeight: 18 },
  changelogWrap: {
    marginTop: 10,
    backgroundColor: Colors.surface,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  changelogTitle: { fontSize: 11, fontWeight: '700', color: Colors.textMuted, marginBottom: 4 },
  releaseNotes: {
    fontSize: 12,
    color: Colors.text,
    lineHeight: 17,
  },
  installBtn: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.primary,
    paddingVertical: 12,
    borderRadius: 12,
  },
  installBtnText: { fontSize: 14, fontWeight: '700', color: Colors.white },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textMuted,
    marginTop: 12,
    marginBottom: 4,
  },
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
  saveBtn: {
    marginTop: 16,
    backgroundColor: Colors.primary,
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: 'center',
  },
  saveBtnText: { color: Colors.white, fontWeight: '700', fontSize: 14 },
  logoutBtn: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
  },
  logoutText: { color: Colors.error, fontWeight: '700', fontSize: 14 },
  btnDisabled: { opacity: 0.55 },
});
