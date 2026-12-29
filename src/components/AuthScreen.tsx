import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { saveLocalProfile } from '@/lib/coupleSession';
import { supabase } from '@/lib/supabase';
import { Colors } from '@/theme/colors';

export function AuthScreen() {
  const [isRegister, setIsRegister] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [myName, setMyName] = useState('');
  const [partnerName, setPartnerName] = useState('');
  const [coupleCode, setCoupleCode] = useState('MYLOVE');
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; isError: boolean } | null>(null);

  const handleSubmit = async () => {
    const cleanEmail = email.trim();
    if (!cleanEmail || password.length < 6) {
      setFeedback({
        text: 'Email wajib diisi & password minimal 6 karakter.',
        isError: true,
      });
      return;
    }

    if (isRegister && (!myName.trim() || coupleCode.trim().length < 3)) {
      setFeedback({
        text: 'Nama panggilan & Kode Pasangan (min. 3 karakter) wajib diisi.',
        isError: true,
      });
      return;
    }

    setLoading(true);
    setFeedback(null);

    try {
      if (isRegister) {
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            data: {
              name: myName.trim(),
              partner_name: partnerName.trim() || 'Sayang',
              couple_code: coupleCode.trim().toUpperCase(),
            },
          },
        });

        if (error) throw error;

        if (data.user) {
          await saveLocalProfile(
            {
              coupleCode: coupleCode.trim().toUpperCase(),
              myName: myName.trim(),
              partnerName: partnerName.trim() || 'Sayang',
            },
            data.user.id
          );
        }

        if (!data.session) {
          setFeedback({
            text: 'Pendaftaran berhasil! Cek email untuk konfirmasi lalu login.',
            isError: false,
          });
          setIsRegister(false);
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (error) throw error;
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Autentikasi gagal.';
      setFeedback({ text: msg, isError: true });
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.logoCircle}>
          <Ionicons name="heart" size={34} color={Colors.primary} />
        </View>
        <Text style={styles.title}>My Love</Text>
        <Text style={styles.subtitle}>
          {isRegister ? 'Buat akun & hubungkan kode pasangan' : 'Masuk ke ruang berdua'}
        </Text>

        <View style={styles.card}>
          {isRegister && (
            <>
              <Text style={styles.label}>Nama Panggilan Kamu</Text>
              <TextInput
                value={myName}
                onChangeText={setMyName}
                placeholder="Contoh: Budi"
                placeholderTextColor={Colors.textMuted}
                style={styles.input}
              />

              <Text style={styles.label}>Nama Panggilan Pasangan</Text>
              <TextInput
                value={partnerName}
                onChangeText={setPartnerName}
                placeholder="Contoh: Sari"
                placeholderTextColor={Colors.textMuted}
                style={styles.input}
              />

              <Text style={styles.label}>Kode Pasangan (sama di 2 HP)</Text>
              <TextInput
                value={coupleCode}
                onChangeText={setCoupleCode}
                autoCapitalize="characters"
                placeholder="MYLOVE"
                placeholderTextColor={Colors.textMuted}
                style={styles.input}
              />
            </>
          )}

          <Text style={styles.label}>Email</Text>
          <TextInput
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            placeholder="nama@email.com"
            placeholderTextColor={Colors.textMuted}
            style={styles.input}
          />

          <Text style={styles.label}>Password</Text>
          <TextInput
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            placeholder="Minimal 6 karakter"
            placeholderTextColor={Colors.textMuted}
            style={styles.input}
          />

          {feedback && (
            <Text
              style={[
                styles.feedback,
                feedback.isError ? styles.feedbackErr : styles.feedbackOk,
              ]}
            >
              {feedback.text}
            </Text>
          )}

          <Pressable
            onPress={handleSubmit}
            disabled={loading}
            style={[styles.submitBtn, loading && styles.submitBtnDisabled]}
          >
            {loading ? (
              <ActivityIndicator color={Colors.white} />
            ) : (
              <Text style={styles.submitText}>{isRegister ? 'Daftar' : 'Masuk'}</Text>
            )}
          </Pressable>

          <Pressable
            onPress={() => {
              setIsRegister((v) => !v);
              setFeedback(null);
            }}
            disabled={loading}
            style={styles.switchBtn}
          >
            <Text style={styles.switchText}>
              {isRegister
                ? 'Sudah punya akun? Masuk'
                : 'Belum punya akun? Daftar sekarang'}
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 22,
    paddingVertical: 32,
  },
  logoCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  title: {
    fontSize: 26,
    fontWeight: '800',
    color: Colors.text,
    textAlign: 'center',
    marginTop: 12,
  },
  subtitle: {
    fontSize: 14,
    color: Colors.textMuted,
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 20,
  },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: 22,
    padding: 20,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textMuted,
    marginTop: 10,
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
  feedback: { marginTop: 12, fontSize: 13, textAlign: 'center', fontWeight: '600' },
  feedbackErr: { color: Colors.error },
  feedbackOk: { color: Colors.primary },
  submitBtn: {
    marginTop: 18,
    backgroundColor: Colors.primary,
    paddingVertical: 13,
    borderRadius: 14,
    alignItems: 'center',
  },
  submitBtnDisabled: { opacity: 0.6 },
  submitText: { color: Colors.white, fontSize: 15, fontWeight: '700' },
  switchBtn: { marginTop: 14, alignItems: 'center', paddingVertical: 4 },
  switchText: { color: Colors.primary, fontSize: 13, fontWeight: '600' },
});
