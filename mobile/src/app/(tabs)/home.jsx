import React, { useEffect, useState, useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Pressable, Image } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Avatar, SectionHeader, Loading, EmptyState } from '../../components/ui';
import EventCard from '../../components/EventCard';
import MediaCarousel from '../../components/MediaCarousel';
import { radius, shadow, CATEGORY_COLORS } from '../../theme';
import { useColors } from '../../context/ThemeContext';
import { subscribeEvents, subscribeGroups, toggleListField, eventLocation } from '../../lib/api';
import { CATEGORIES, coverFor } from '../../lib/catalog';
import { useAuth } from '../../context/AuthContext';

export default function HomeScreen() {
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const router = useRouter();
  const { user, profile, displayName } = useAuth();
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
  const upcoming = events.slice(0, 6);
  const myGroups = groups.filter((g) => joinedGroups.includes(g.id));

  const heroSlides = useMemo(() => {
    const picked = events.filter((e) => e.coverImage || (e.media && e.media.length)).slice(0, 4);
    return picked.map((e) => {
      const media = (e.media || []).filter((m) => m && (m.url || m.uri));
      const first = media[0] || { type: 'image', url: e.coverImage || coverFor(e.category) };
      return {
        ...first,
        id: e.id,
        eventId: e.id,
        badge: e.category,
        title: e.title,
        subtitle: eventLocation(e),
      };
    });
  }, [events]);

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
          <Text style={styles.hello}>Hello, {firstName}</Text>
          <Text style={styles.subhello}>What do you want to experience today?</Text>
        </View>
        <TouchableOpacity onPress={() => router.push('/profile')} hitSlop={8}>
          <Avatar name={displayName || 'U'} uri={profile?.photoURL} size={42} />
        </TouchableOpacity>
      </View>

      <Pressable style={styles.search} onPress={() => router.push('/discover')}>
        <Ionicons name="search" size={18} color={colors.muted} />
        <Text style={{ color: colors.muted, marginLeft: 8, flex: 1 }}>Search events, cities, topics...</Text>
        <Ionicons name="options-outline" size={18} color={colors.primary} />
      </Pressable>

      {heroSlides.length > 0 ? (
        <View style={{ marginTop: 16 }}>
          <MediaCarousel
            slides={heroSlides}
            height={196}
            onPressSlide={(slide) => slide?.eventId && router.push(`/event/${slide.eventId}`)}
          />
        </View>
      ) : null}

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
              <View style={[styles.catIcon, { borderColor: color }]}>
                <Image source={{ uri: coverFor(cat.name) }} style={StyleSheet.absoluteFill} resizeMode="cover" />
                <View style={styles.catShade} />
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
              onPress={() => router.push(`/group/${group.id}`)}
            >
              <Image
                source={{ uri: group.coverImage || coverFor(group.category) }}
                style={styles.groupCover}
                resizeMode="cover"
              />
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={styles.groupName}>{group.name}</Text>
                <Text style={styles.groupSub} numberOfLines={1}>{group.subtitle || group.description}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.muted} />
            </TouchableOpacity>
          ))}
        </>
      ) : (
        <View style={[styles.promo, { marginTop: 20 }]}>
          <Image source={{ uri: coverFor('Community') }} style={styles.promoImg} resizeMode="cover" />
          <View style={styles.promoBody}>
            <Text style={styles.promoTitle}>Find your people</Text>
            <Text style={styles.promoText}>
              Join a community group and plan your next event with others.
            </Text>
            <TouchableOpacity onPress={() => router.push('/community')} style={styles.promoBtn}>
              <Text style={{ color: '#fff', fontWeight: '700' }}>Explore groups</Text>
              <Ionicons name="arrow-forward" size={16} color="#fff" style={{ marginLeft: 6 }} />
            </TouchableOpacity>
          </View>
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
  cat: { alignItems: 'center', marginRight: 14, width: 66 },
  catIcon: {
    width: 56,
    height: 56,
    borderRadius: 18,
    overflow: 'hidden',
    marginBottom: 6,
    borderWidth: 1.5,
    backgroundColor: colors.soft,
  },
  catShade: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(12,10,30,0.18)' },
  catText: { fontSize: 12, fontWeight: '600', color: colors.text },
  groupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: radius.md,
    padding: 10,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  groupCover: { width: 46, height: 46, borderRadius: 12, backgroundColor: colors.soft },
  groupName: { fontSize: 14, fontWeight: '700', color: colors.text },
  groupSub: { fontSize: 12, color: colors.muted, marginTop: 2 },
  promo: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
    ...shadow,
  },
  promoImg: { width: '100%', height: 110, backgroundColor: colors.soft },
  promoBody: { padding: 16 },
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
