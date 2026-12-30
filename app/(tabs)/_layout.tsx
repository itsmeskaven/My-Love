import { Ionicons } from '@expo/vector-icons';
import { Tabs, useRouter } from 'expo-router';
import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { Colors } from '@/theme/colors';

export const unstable_settings = {
  initialRouteName: 'index',
};

function BackToHomeButton() {
  const router = useRouter();
  return (
    <Pressable
      onPress={() => router.navigate('/')}
      style={styles.backBtn}
      hitSlop={8}
    >
      <Ionicons name="chevron-back" size={22} color={Colors.primary} />
      <Text style={styles.backLabel}>Home</Text>
    </Pressable>
  );
}

export default function TabsLayout() {
  return (
    <Tabs
      backBehavior="initialRoute"
      screenOptions={{
        headerStyle: { backgroundColor: Colors.surface },
        headerTintColor: Colors.text,
        headerTitleStyle: { fontWeight: '700' },
        headerShadowVisible: false,
        tabBarActiveTintColor: Colors.primary,
        tabBarInactiveTintColor: Colors.textMuted,
        tabBarStyle: {
          backgroundColor: Colors.surface,
          borderTopColor: Colors.border,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          headerShown: false,
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="heart"
              size={size}
              color={typeof color === 'string' ? color : Colors.textMuted}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="chat"
        options={{
          title: 'Chat',
          headerShown: false,
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="chatbubble-ellipses"
              size={size}
              color={typeof color === 'string' ? color : Colors.textMuted}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="location"
        options={{
          title: 'Lokasi',
          headerShown: false,
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="location"
              size={size}
              color={typeof color === 'string' ? color : Colors.textMuted}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Settings',
          headerLeft: () => <BackToHomeButton />,
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="settings"
              size={size}
              color={typeof color === 'string' ? color : Colors.textMuted}
            />
          ),
        }}
      />

      {/* Halaman fitur dari Grid Home (kembali ke Home dengan mulus) */}
      <Tabs.Screen
        name="memories"
        options={{
          title: 'Shared Memories',
          href: null,
          headerLeft: () => <BackToHomeButton />,
        }}
      />
      <Tabs.Screen
        name="games"
        options={{
          title: 'Mini Games',
          href: null,
          headerLeft: () => <BackToHomeButton />,
        }}
      />
      <Tabs.Screen
        name="savings"
        options={{
          title: 'Tabungan Pasangan',
          href: null,
          headerLeft: () => <BackToHomeButton />,
        }}
      />
      <Tabs.Screen
        name="calendar"
        options={{
          title: 'Kalender Pasangan',
          href: null,
          headerLeft: () => <BackToHomeButton />,
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 10,
    paddingRight: 6,
    paddingVertical: 4,
  },
  backLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.primary,
    marginLeft: 1,
  },
});
