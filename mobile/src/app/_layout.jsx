import React, { useEffect, useState } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { View, ActivityIndicator, Text } from 'react-native';
import { useFonts } from 'expo-font';
import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
} from '@expo-google-fonts/plus-jakarta-sans';
import { Sora_700Bold, Sora_800ExtraBold } from '@expo-google-fonts/sora';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { ThemeProvider, useTheme } from '../context/ThemeContext';
import { subscribeEvents } from '../lib/api';
import { syncEventReminders } from '../lib/remindersNative';
import { registerPushToken, ensureChatChannel } from '../lib/push';
import * as Notifications from 'expo-notifications';

// Event pages are public. Anyone can look at a published event without an account.
const PUBLIC_ROUTES = new Set(['index', 'login', 'signup', 'event']);

function RootNavigator() {
  const { user, initializing } = useAuth();
  const { colors, isDark } = useTheme();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (initializing) return;
    const first = segments[0];
    const onPublicRoute = !first || PUBLIC_ROUTES.has(first);

    if (!user && !onPublicRoute) {
      router.replace('/login');
    }
  }, [user, initializing, segments, router]);

  if (initializing) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg }}>
        <ActivityIndicator color={colors.primary} size="large" />
        <Text style={{ marginTop: 12, color: colors.muted }}>Loading EventPadi...</Text>
      </View>
    );
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.bg },
      }}
    >
      <Stack.Screen name="index" />
      <Stack.Screen name="login" />
      <Stack.Screen name="signup" />
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="event/[id]" />
      <Stack.Screen name="chat/[cid]" />
      <Stack.Screen name="group/[gid]" />
      <Stack.Screen name="create-event" options={{ presentation: 'modal' }} />
      <Stack.Screen name="organizer-verify" />
      <Stack.Screen name="organizer" />
      <Stack.Screen name="scan" />
      <Stack.Screen name="ticket/[eventId]" />
      <Stack.Screen name="notifications" />
    </Stack>
  );
}

export default function RootLayout() {
  // Load the EventPadi fonts once. Every Text and TextInput uses them.
  const [fontsLoaded, fontError] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    Sora_700Bold,
    Sora_800ExtraBold,
  });

  if (!fontsLoaded && !fontError) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F8F7FC' }}>
        <ActivityIndicator color="#7C3AED" size="large" />
        <Text style={{ marginTop: 12, color: '#6B7280' }}>Loading EventPadi...</Text>
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AuthProvider>
          <RootWithStatusBar />
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

// Keep the phone's scheduled event reminders in step with the saved list,
// the RSVP list and the event details. Runs only when reminders are on.
function ReminderSync() {
  const { user, profile } = useAuth();
  const [events, setEvents] = useState([]);

  useEffect(() => {
    if (!user) {
      setEvents([]);
      return undefined;
    }
    return subscribeEvents(setEvents, undefined, user.uid);
  }, [user]);

  useEffect(() => {
    if (!user) return undefined;
    const timer = setTimeout(() => {
      syncEventReminders(events, profile).catch(() => {});
    }, 800);
    return () => clearTimeout(timer);
  }, [user, events, profile]);

  return null;
}

// Save this phone's push token for chat messages and open the chat when the
// user taps a chat notification.
function PushSync() {
  const { user } = useAuth();
  const router = useRouter();

  useEffect(() => {
    ensureChatChannel();
  }, []);

  useEffect(() => {
    if (!user) return undefined;
    registerPushToken(user.uid).catch(() => {});
    return undefined;
  }, [user]);

  useEffect(() => {
    const openFromResponse = (response) => {
      const data = response?.notification?.request?.content?.data || {};
      const cid = data.conversationId;
      if (cid) router.push(`/chat/${cid}`);
    };
    const sub = Notifications.addNotificationResponseReceivedListener(openFromResponse);
    Notifications.getLastNotificationResponseAsync()
      .then((response) => {
        if (response) openFromResponse(response);
      })
      .catch(() => {});
    return () => sub.remove();
  }, [router]);

  return null;
}

function RootWithStatusBar() {
  const { isDark } = useTheme();
  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <ReminderSync />
      <PushSync />
      <RootNavigator />
    </>
  );
}
