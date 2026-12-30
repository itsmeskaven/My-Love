import { Ionicons } from '@expo/vector-icons';
import * as Updates from 'expo-updates';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  checkFetchAndReloadOta,
  getCurrentAppVersion,
  getShortUpdateId,
  getUpdateChannelLabel,
} from '@/lib/appUpdater';
import { Colors } from '@/theme/colors';

export default function SettingsTabScreen() {
  const currentVersion = getCurrentAppVersion();
  const { isDownloading, downloadProgress } = Updates.useUpdates();

  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isError, setIsError] = useState(false);

  const progressPct =
    typeof downloadProgress === 'number'
      ? Math.min(100, Math.max(5, Math.round(downloadProgress * 100)))
      : isDownloading
        ? 50
        : 0;

  const handleCheckForUpdate = async () => {
    if (busy || isDownloading) return;
    setBusy(true);
    setIsError(false);
    setStatusMessage('Memeriksa pembaruan...');

    try {
      const outcome = await checkFetchAndReloadOta({
        onStatus: (txt) => setStatusMessage(txt),
      });

      if (outcome === 'up_to_date') {
        setStatusMessage(
          `Aplikasi sudah menggunakan pembaruan terbaru (v${currentVersion}).`
        );
      } else if (outcome === 'dev_disabled') {
        setStatusMessage(
          'Mode pengembangan aktif. In-app OTA update berjalan otomatis pada aplikasi APK terpasang.'
        );
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Gagal memeriksa pembaruan OTA.';
      setIsError(true);
      setStatusMessage(msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.screen}>
      <View style={styles.card}>
        <Image
          source={require('../../assets/logo.png')}
          style={styles.logo}
          resizeMode="contain"
        />
        <Text style={styles.appName}>My Love</Text>
        <Text style={styles.versionInfo}>
          Versi v{currentVersion} · Runtime {Updates.runtimeVersion ?? '1.0.0'}
        </Text>
        <Text style={styles.metaSub}>
          Channel: {getUpdateChannelLabel()} · Build: {getShortUpdateId()}
        </Text>

        {(busy || isDownloading) && (
          <View style={styles.progressWrap}>
            <View style={styles.progressTrack}>
              <View
                style={[
                  styles.progressFill,
                  { width: `${progressPct > 0 ? progressPct : 35}%` },
                ]}
              />
            </View>
            <Text style={styles.progressLabel}>
              {isDownloading && typeof downloadProgress === 'number'
                ? `Mengunduh pembaruan... ${progressPct}%`
                : statusMessage ?? 'Memproses...'}
            </Text>
          </View>
        )}

        <Pressable
          onPress={handleCheckForUpdate}
          disabled={busy || isDownloading}
          style={[styles.updateBtn, (busy || isDownloading) && styles.btnDisabled]}
        >
          {busy || isDownloading ? (
            <ActivityIndicator size="small" color={Colors.white} />
          ) : (
            <>
              <Ionicons name="cloud-download-outline" size={20} color={Colors.white} />
              <Text style={styles.updateBtnText}>Check for Update</Text>
            </>
          )}
        </Pressable>

        {!busy && !isDownloading && statusMessage && (
          <View
            style={[
              styles.noticeBox,
              isError ? styles.noticeError : styles.noticeSuccess,
            ]}
          >
            <Ionicons
              name={isError ? 'alert-circle' : 'checkmark-circle'}
              size={18}
              color={isError ? Colors.error : '#15803D'}
            />
            <Text
              style={[
                styles.noticeText,
                isError ? styles.noticeTextError : styles.noticeTextSuccess,
              ]}
            >
              {statusMessage}
            </Text>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.background,
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: 24,
    padding: 26,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    shadowColor: Colors.shadow,
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.16,
    shadowRadius: 12,
    elevation: 3,
  },
  logo: { width: 72, height: 72, marginBottom: 10 },
  appName: { fontSize: 22, fontWeight: '800', color: Colors.text },
  versionInfo: {
    fontSize: 13.5,
    fontWeight: '600',
    color: Colors.textMuted,
    marginTop: 4,
  },
  metaSub: {
    fontSize: 11.5,
    color: Colors.textMuted,
    marginTop: 3,
    marginBottom: 22,
  },
  progressWrap: { width: '100%', marginBottom: 16, gap: 6 },
  progressTrack: {
    height: 8,
    borderRadius: 99,
    backgroundColor: Colors.surfaceMuted,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: Colors.primary,
    borderRadius: 99,
  },
  progressLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.primaryDark,
    textAlign: 'center',
  },
  updateBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.primary,
    paddingVertical: 14,
    borderRadius: 16,
  },
  btnDisabled: { opacity: 0.6 },
  updateBtnText: { fontSize: 15, fontWeight: '700', color: Colors.white },
  noticeBox: {
    marginTop: 16,
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 14,
  },
  noticeSuccess: { backgroundColor: '#F0FDF4' },
  noticeError: { backgroundColor: '#FEF2F2' },
  noticeText: { flex: 1, fontSize: 12.5, fontWeight: '600', lineHeight: 18 },
  noticeTextSuccess: { color: '#166534' },
  noticeTextError: { color: Colors.error },
});
