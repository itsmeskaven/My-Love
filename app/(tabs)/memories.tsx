import { StyleSheet, Text, View } from 'react-native';
import { Colors } from '@/theme/colors';

export default function MemoriesTabScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Shared Memories</Text>
      <Text style={styles.subtitle}>
        Galeri foto WebP tajam & video hemat kuota (maks 30 detik / 720p)
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: Colors.text,
  },
  subtitle: {
    marginTop: 8,
    fontSize: 14,
    color: Colors.textMuted,
    textAlign: 'center',
  },
});
