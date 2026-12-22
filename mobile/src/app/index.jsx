import React, { useMemo } from 'react';
import {
  View,
  StyleSheet,
} from 'react-native';
import { Text } from '../components/Type';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Brand } from '../components/ui';
import MediaCarousel from '../components/MediaCarousel';
import { radius } from '../theme';
import { useColors } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { SEED_SLIDES } from '../lib/catalog';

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

        <View style={{ marginTop: 20 }}>
          <MediaCarousel slides={SEED_SLIDES} height={230} />
        </View>

        <View style={{ marginTop: 22 }}>
          {FEATURES.map((f) => (
            <View key={f.title} style={styles.feature}>
              <View style={styles.featureIcon}>
                <Ionicons name={f.icon} size={19} color={colors.primary} />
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
    feature: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
    featureIcon: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: colors.soft,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: 12,
    },
    featureTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
    featureText: { fontSize: 13, color: colors.muted, marginTop: 2 },
  });
