import { Ionicons } from '@expo/vector-icons';
import * as Updates from 'expo-updates';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  checkAppUpdate,
  getCurrentAppVersion,
  getShortUpdateId,
  getUpdateChannelLabel,
  type GithubReleaseUpdateInfo,
} from '@/lib/appUpdater';
import { Colors } from '@/theme/colors';

export default function SettingsTabScreen() {
  const currentVersion = getCurrentAppVersion();
  const { isDownloading, downloadProgress } = Updates.useUpdates();

  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isError, setIsError] = useState(false);
  const [availableRelease, setAvailableRelease] =
    useState<GithubReleaseUpdateInfo | null>(null);

  const progressPct =
    typeof downloadProgress === 'number'
      ? Math.min(100, Math.max(5, Math.round(downloadProgress * 100)))
      : isDownloading
        ? 50
        : 0;

  const handleDownloadApk = async (release: GithubReleaseUpdateInfo) => {
    try {
      await Linking.openURL(release.apkDownloadUrl);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Tidak dapat membuka link unduhan APK.';
      Alert.alert('Gagal Mengunduh APK', msg);
    }
  };

  const handleCheckForUpdate = async () => {
    if (busy || isDownloading) return;
    setBusy(true);
    setIsError(false);
    setAvailableRelease(null);
    setStatusMessage('Memeriksa pembaruan...');

    try {
      const result = await checkAppUpdate({
        onStatus: (txt) => setStatusMessage(txt),
      });

      if (result.kind === 'github_apk_available') {
        setAvailableRelease(result.release);
        setStatusMessage(
          `Pembaruan tersedia: v${result.release.latestVersion} (versi saat ini v${result.currentVersion}).`
        );
      } else if (result.kind === 'up_to_date') {
        setStatusMessage(
          `Aplikasi sudah menggunakan versi terbaru (v${result.currentVersion}).`
        );
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Gagal memeriksa pembaruan aplikasi.';
      setIsError(true);
      setStatusMessage(msg);
      Alert.alert('Gagal Memeriksa Pembaruan', msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.card}>
        <Image
          source={require('../../assets/logo.png')}
          style={styles.logo}
          resizeMode="contain"
        />
        <Text style={styles.appName}>My Love</Text>
        <Text style={styles.versionInfo}>
          Versi v{currentVersion} · Runtime {Updates.runtimeVersion ?? currentVersion}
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
                  { width: `${progressPct > 0 ? progressPct : 40}%` },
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

        {availableRelease && !busy && (
          <View style={styles.releaseBox}>
            <View style={styles.releaseHeader}>
              <Ionicons name="sparkles" size={18} color={Colors.primary} />
              <Text style={styles.releaseTitle}>
                Versi Baru v{availableRelease.latestVersion} Tersedia!
              </Text>
            </View>
            <Text style={styles.releaseMeta}>
              {availableRelease.releaseName}
              {availableRelease.apkSizeMb ? ` · ${availableRelease.apkSizeMb} MB` : ''}
            </Text>
            {availableRelease.releaseNotes ? (
              <Text style={styles.releaseNotes} numberOfLines={6}>
                {availableRelease.releaseNotes}
              </Text>
            ) : null}

            <Pressable
              onPress={() => handleDownloadApk(availableRelease)}
              style={styles.downloadBtn}
            >
              <Ionicons name="download-outline" size={20} color={Colors.white} />
              <Text style={styles.downloadBtnText}>
                Download & Update Sekarang (v{availableRelease.latestVersion})
              </Text>
            </Pressable>
          </View>
        )}

        <Pressable
          onPress={handleCheckForUpdate}
          disabled={busy || isDownloading}
          style={[
            availableRelease ? styles.recheckBtn : styles.updateBtn,
            (busy || isDownloading) && styles.btnDisabled,
          ]}
        >
          {busy || isDownloading ? (
            <ActivityIndicator
              size="small"
              color={availableRelease ? Colors.primary : Colors.white}
            />
          ) : (
            <>
              <Ionicons
                name="refresh-outline"
                size={20}
                color={availableRelease ? Colors.primary : Colors.white}
              />
              <Text
                style={
                  availableRelease ? styles.recheckBtnText : styles.updateBtnText
                }
              >
                {availableRelease ? 'Cek Ulang Pembaruan' : 'Check for Update'}
              </Text>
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
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  scrollContent: {
    flexGrow: 1,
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
  releaseBox: {
    width: '100%',
    backgroundColor: Colors.surfaceMuted,
    borderWidth: 1,
    borderColor: Colors.secondary,
    borderRadius: 18,
    padding: 16,
    marginBottom: 12,
    gap: 8,
  },
  releaseHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  releaseTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.primaryDark,
  },
  releaseMeta: {
    fontSize: 12.5,
    fontWeight: '600',
    color: Colors.textMuted,
  },
  releaseNotes: {
    fontSize: 12.5,
    color: Colors.text,
    lineHeight: 18,
    backgroundColor: Colors.surface,
    padding: 10,
    borderRadius: 12,
  },
  downloadBtn: {
    marginTop: 4,
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#15803D',
    paddingVertical: 14,
    borderRadius: 14,
  },
  downloadBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.white,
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
  recheckBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.primary,
    paddingVertical: 12,
    borderRadius: 16,
  },
  recheckBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.primary,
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
