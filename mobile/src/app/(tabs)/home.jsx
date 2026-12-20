import React, { useEffect, useState, useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Avatar, SectionHeader, Loading, EmptyState } from '../../components/ui';
import EventCard from '../../components/EventCard';
import { useColors, radius, shadow, CATEGORY_COLORS  } from '../../theme';
import { subscribeEvents, subscribeGroups, toggleListField } from '../../lib/api';
import { CATEGORIES } from '../../lib/catalog';
import { useAuth } from '../../context/AuthContext';

export default function HomeScreen() {
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const router = useRouter();
  const { user, profile, displayName, saveProfile } = useAuth();
  const [events, setEvents] = useState([]);
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubEvents = subscribeEvents((list) => {
      setEvents(list);
      setLoading(false);
    });
    const unsubGroups = subscribeGroups(setGroups);
    return () => {
      unsubEvents();
      unsubGroups();
    };
  }, []);

  const favorites = profile?.favoriteEventIds || [];
  const joinedGroups = profile?.joinedGroupIds || [];
  const firstName = (displayName || 'there').split(' ')[0];
  const upcoming = events.slice(0, 5);
  const myGroups = groups.filter((g) => joinedGroups.includes(g.id));

  const toggleFavorite = async (event) => {
    if (!user) return;
    const isFav = favorites.includes(event.id);
    try {
      await toggleListField(user.uid, 'favoriteEventIds', event.id, !isFav);
    } catch (e) {
      // Keep the UI calm; the list updates again on the next profile change.
    }
  };

  if (loading) return <Loading label="Finding events for you..." />;

  return (
    <Screen style={{ paddingBottom: 12 }}>
      <View style={styles.topRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.hello}>Hello, {firstName} 👋</Text>
          <Text style={styles.subhello}>What do you want to experience today?</Text>
        </View>
        <TouchableOpacity onPress={() => router.push('/profile')} hitSlop={8}>
          <Avatar name={displayName || 'U'} size={42} />
        </TouchableOpacity>
      </View>

      <Pressable style={styles.search} onPress={() => router.push('/discover')}>
        <Ionicons name="search" size={18} color={colors.muted} />
        <Text style={{ color: colors.muted, marginLeft: 8, flex: 1 }}>Search events, cities, topics...</Text>
        <Ionicons name="options-outline" size={18} color={colors.primary} />
      </Pressable>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ marginTop: 16, marginBottom: 6 }}
      >
        {CATEGORIES.filter((c) => c.name !== 'All').map((cat) => {
          const color = CATEGORY_COLORS[cat.name] || colors.primary;
          return (
            <TouchableOpacity
              key={cat.name}
              activeOpacity={0.8}
              onPress={() => router.push({ pathname: '/discover', params: { category: cat.name } })}
              style={styles.cat}
            >
              <View style={[styles.catIcon, { backgroundColor: color + '18' }]}>
                <Ionicons name={cat.icon} size={20} color={color} />
              </View>
              <Text style={styles.catText}>{cat.name}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <SectionHeader title="Upcoming events" actionLabel="See all" onAction={() => router.push('/discover')} />
      {upcoming.length === 0 ? (
        <EmptyState icon="calendar-outline" title="No events yet" message="Create the first event in your area." />
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -18 }} contentContainerStyle={{ paddingHorizontal: 18 }}>
          {upcoming.map((event) => (
            <EventCard
              key={event.id}
              event={event}
              compact
              isFavorite={favorites.includes(event.id)}
              onToggleFavorite={() => toggleFavorite(event)}
              onPress={() => router.push(`/event/${event.id}`)}
            />
          ))}
        </ScrollView>
      )}

      {myGroups.length > 0 ? (
        <>
          <SectionHeader title="Your groups" actionLabel="Manage" onAction={() => router.push('/community')} />
          {myGroups.map((group) => (
            <TouchableOpacity
              key={group.id}
              style={styles.groupRow}
              activeOpacity={0.85}
              onPress={() => router.push('/community')}
            >
              <View style={styles.groupEmoji}>
                <Text style={{ fontSize: 22 }}>{group.emoji}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.groupName}>{group.name}</Text>
                <Text style={styles.groupSub} numberOfLines={1}>{group.subtitle}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.muted} />
            </TouchableOpacity>
          ))}
        </>
      ) : (
        <View style={[styles.promo, { marginTop: 20 }]}>
          <View style={{ flex: 1 }}>
            <Text style={styles.promoTitle}>Find your people</Text>
            <Text style={styles.promoText}>
              Join a community group and plan your next event with others.
            </Text>
            <TouchableOpacity onPress={() => router.push('/community')} style={styles.promoBtn}>
              <Text style={{ color: '#fff', fontWeight: '700' }}>Explore groups</Text>
              <Ionicons name="arrow-forward" size={16} color="#fff" style={{ marginLeft: 6 }} />
            </TouchableOpacity>
          </View>
          <Text style={{ fontSize: 46 }}>🤝</Text>
        </View>
      )}

      <TouchableOpacity style={styles.cta} activeOpacity={0.9} onPress={() => router.push('/create-event')}>
        <Ionicons name="add-circle" size={22} color="#fff" />
        <View style={{ marginLeft: 10, flex: 1 }}>
          <Text style={{ color: '#fff', fontWeight: '800', fontSize: 15 }}>Hosting something?</Text>
          <Text style={{ color: '#EDE9FE', fontSize: 12, marginTop: 2 }}>Create your own event in a minute.</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color="#fff" />
      </TouchableOpacity>
    </Screen>
  );
}

const createStyles = (colors) =>
  StyleSheet.create({
  topRow: { flexDirection: 'row', alignItems: 'center', marginTop: 6, marginBottom: 16 },
  hello: { fontSize: 24, fontWeight: '800', color: colors.text },
  subhello: { fontSize: 13, color: colors.muted, marginTop: 4 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadow,
  },
  cat: { alignItems: 'center', marginRight: 16, width: 64 },
  catIcon: { width: 52, height: 52, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  catText: { fontSize: 12, fontWeight: '600', color: colors.text },
  groupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: radius.md,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  groupEmoji: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: colors.soft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  groupName: { fontSize: 14, fontWeight: '700', color: colors.text },
  groupSub: { fontSize: 12, color: colors.muted, marginTop: 2 },
  promo: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: 18,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadow,
  },
  promoTitle: { fontSize: 17, fontWeight: '800', color: colors.text },
  promoText: { fontSize: 13, color: colors.muted, marginTop: 4, lineHeight: 19 },
  promoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primary,
    alignSelf: 'flex-start',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: radius.sm,
    marginTop: 12,
  },
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: radius.lg,
    padding: 16,
    marginTop: 18,
  },
});
