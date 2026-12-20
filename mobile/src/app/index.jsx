import React, { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Brand } from '../components/ui';
import { useColors, radius  } from '../theme';
import { useAuth } from '../context/AuthContext';

const FEATURES = [
  { icon: 'compass-outline', title: 'Discover events near you', text: 'Concerts, tech meetups, food fairs and more.' },
  { icon: 'people-outline', title: 'Join communities', text: 'Find your people and plan together.' },
  { icon: 'chatbubbles-outline', title: 'Chat before you go', text: 'Message attendees and never show up alone.' },
];

export default function Landing() {
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const router = useRouter();
  const { user } = useAuth();

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
      <View style={{ flex: 1, padding: 22 }}>
        <View style={{ marginTop: 8 }}>
          <Brand size="lg" />
        </View>

        <LinearGradient
          colors={[colors.primary, colors.accent]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.hero}
        >
          <Text style={styles.heroTitle}>Connect, explore, experience.</Text>
          <Text style={styles.heroText}>
            Your next great event is closer than you think. Find it, save it and go with friends.
          </Text>
        </LinearGradient>

        <View style={{ marginTop: 26 }}>
          {FEATURES.map((f) => (
            <View key={f.title} style={styles.feature}>
              <View style={styles.featureIcon}>
                <Ionicons name={f.icon} size={20} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.featureTitle}>{f.title}</Text>
                <Text style={styles.featureText}>{f.text}</Text>
              </View>
            </View>
          ))}
        </View>

        <View style={{ flex: 1 }} />

        {user ? (
          <Button title="Continue to EventPadi" icon="arrow-forward" onPress={() => router.replace('/home')} />
        ) : (
          <>
            <Button title="Get started" icon="sparkles-outline" onPress={() => router.push('/signup')} />
            <Button
              title="I already have an account"
              variant="outline"
              onPress={() => router.push('/login')}
              style={{ marginTop: 10 }}
            />
          </>
        )}
      </View>
    </SafeAreaView>
  );
}

const createStyles = (colors) =>
  StyleSheet.create({
  hero: {
    marginTop: 26,
    borderRadius: radius.lg,
    padding: 24,
    minHeight: 190,
    justifyContent: 'center',
  },
  heroTitle: { color: '#fff', fontSize: 28, fontWeight: '800', lineHeight: 34 },
  heroText: { color: '#F5F3FF', fontSize: 15, marginTop: 10, lineHeight: 22 },
  feature: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
  featureIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.soft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  featureTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  featureText: { fontSize: 13, color: colors.muted, marginTop: 2 },
});
