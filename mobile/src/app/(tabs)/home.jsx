import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, TouchableOpacity, StyleSheet, ScrollView, Pressable, Image, Animated, Easing } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Screen, Avatar, SectionHeader, Loading, EmptyState } from '../../components/ui';
import { Text } from '../../components/Type';
import EventCard from '../../components/EventCard';
import MediaCarousel from '../../components/MediaCarousel';
import { radius, shadow, CATEGORY_COLORS } from '../../theme';
import { useColors } from '../../context/ThemeContext';
import { subscribeEvents, subscribeGroups, toggleListField, eventLocation, subscribeNotifications } from '../../lib/api';
import { CATEGORIES, SEED_SLIDES, coverFor, eventInterestScore, matchedInterestNames, sortByInterests } from '../../lib/catalog';
import { formatDate, formatPrice } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';

const HERO_WAIT = 6500;
const HERO_FADE = 1100;

function PhotoHero({ slides, onPress, colors, styles }) {
  const count = slides.length;
  const [index, setIndex] = useState(0);
  const key = slides.map((s) => s.url).join('|');
  const animRef = useRef({ key: '', values: [] });

  if (animRef.current.key !== key) {
    animRef.current = {
      key,
      values: slides.map((_, i) => new Animated.Value(i === 0 ? 1 : 0)),
    };
  }
  const values = animRef.current.values;
  const current = slides[index] || slides[0];

  useEffect(() => {
    setIndex(0);
  }, [key]);

  useEffect(() => {
    if (count < 2) return undefined;
    const timer = setTimeout(() => setIndex((i) => (i + 1) % count), HERO_WAIT);
    return () => clearTimeout(timer);
  }, [index, count, key]);

  useEffect(() => {
    Animated.parallel(
      values.map((value, i) =>
        Animated.timing(value, {
          toValue: i === index ? 1 : 0,
          duration: HERO_FADE,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        })
      )
    ).start();
  }, [index, values]);

  if (!current) return null;
  const color = CATEGORY_COLORS[current.category] || colors.primary;
  const date = current.dateISO ? new Date(current.dateISO) : null;
  const dateText =
    date && !Number.isNaN(date.getTime())
      ? formatDate(current.dateISO, { weekday: 'short', day: 'numeric', month: 'short' })
      : '';

  return (
    <Pressable
      activeOpacity={0.92}
      onPress={() => current.eventId && onPress(current.eventId)}
      style={styles.heroCard}
    >
      <View style={styles.heroMedia}>
        {slides.map((slide, i) => (
          <Animated.View
            key={`${slide.url}-${i}`}
            style={[StyleSheet.absoluteFill, { opacity: values[i] || 0 }]}
          >
            <Image source={{ uri: slide.url }} style={styles.heroImage} resizeMode="cover" />
          </Animated.View>
        ))}
        <LinearGradient
          colors={['rgba(12,8,36,0.1)', 'rgba(12,8,36,0.55)', 'rgba(12,8,36,0.94)']}
          locations={[0, 0.45, 1]}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />
        {count > 1 ? (
          <View style={styles.heroDots} pointerEvents="none">
            {slides.map((slide, i) => (
              <View
                key={`hero-dot-${slide.id}-${i}`}
                style={[styles.heroDot, i === index && styles.heroDotActive]}
              />
            ))}
          </View>
        ) : null}
        <View style={styles.heroCounter}>
          <Ionicons name="images-outline" size={12} color="#fff" />
          <Text style={styles.heroCounterText}>
            {index + 1}/{count}
          </Text>
        </View>

        <View style={styles.heroOverlay}>
          <View style={styles.heroBadgeRow}>
            <View style={styles.heroBadge}>
              <View style={[styles.heroBadgeDot, { backgroundColor: color }]} />
              <Text style={styles.heroBadgeText}>{current.category || 'Event'}</Text>
            </View>
            {current.price !== undefined && current.price !== null ? (
              <Text style={styles.heroPrice}>{formatPrice(current.price)}</Text>
            ) : null}
          </View>
          <Text style={styles.heroTitle} numberOfLines={2}>
            {current.title}
          </Text>
          {current.location ? (
            <View style={styles.heroMetaRow}>
              <Ionicons name="location-outline" size={14} color="rgba(255,255,255,0.8)" />
              <Text style={styles.heroMeta} numberOfLines={1}>
                {current.location}
              </Text>
            </View>
          ) : null}
          <View style={styles.heroFoot}>
            <View style={styles.heroDateRow}>
              <Ionicons name="calendar-outline" size={14} color="#fff" />
              <Text style={styles.heroDate} numberOfLines={1}>
                {dateText || 'Coming soon'}
              </Text>
            </View>
            <View style={styles.heroCta}>
              <Text style={styles.heroCtaText}>View details</Text>
              <Ionicons name="arrow-forward" size={14} color="#18181B" />
            </View>
          </View>
        </View>
      </View>
    </Pressable>
  );
}

export default function HomeScreen() {
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const router = useRouter();
  const { user, profile, displayName } = useAuth();
  const [events, setEvents] = useState([]);
  const [groups, setGroups] = useState([]);
  const [notifications, setNotifications] = useState([]);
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

  useEffect(() => {
    if (!user) {
      setNotifications([]);
      return undefined;
    }
    return subscribeNotifications(user.uid, setNotifications);
  }, [user]);

  const favorites = profile?.favoriteEventIds || [];
  const joinedGroups = profile?.joinedGroupIds || [];
  const interests = useMemo(() => profile?.interests || [], [profile?.interests]);
  const firstName = (displayName || 'there').split(' ')[0];
  const myGroups = groups.filter((g) => joinedGroups.includes(g.id));

  // Events that match the interests picked at sign-up come first.
  const ranked = useMemo(() => sortByInterests(events, interests), [events, interests]);
  const matched = useMemo(
    () => (interests.length ? ranked.filter((e) => eventInterestScore(e, interests) > 0) : []),
    [ranked, interests]
  );
  const recommended = useMemo(() => matched.slice(0, 4), [matched]);
  const moreEvents = useMemo(() => {
    const picked = new Set(recommended.map((e) => e.id));
    return ranked.filter((e) => !picked.has(e.id)).slice(0, 6);
  }, [ranked, recommended]);

  // Top photo carousel: every slide is a photo from an event. Each photo sits
  // in a dark box with its own details panel below, so text stays inside.
  const photoSlides = useMemo(() => {
    const slides = [];
    ranked.forEach((event) => {
      const images = (event.media || []).filter(
        (m) => m && m.type === 'image' && (m.url || m.uri)
      );
      const urls = images.length
        ? images.map((m) => m.url || m.uri)
        : [event.coverImage || coverFor(event.category)];
      urls.slice(0, 2).forEach((url, i) => {
        if (slides.length >= 5 || !url) return;
        if (slides.some((s) => s.url === url)) return;
        slides.push({
          id: `${event.id}-photo-${i}`,
          url,
          eventId: event.id,
          category: event.category,
          title: event.title,
          location: eventLocation(event),
          dateISO: event.dateISO,
          price: event.price,
        });
      });
    });
    if (slides.length) return slides;
    return SEED_SLIDES.filter((s) => s.type === 'image').map((s) => ({
      ...s,
      location: s.subtitle,
    }));
  }, [ranked]);

  // Mid-page video carousel: real event videos, with welcome videos as fallback.
  const videoSlides = useMemo(() => {
    const slides = [];
    ranked.forEach((event) => {
      (event.media || []).forEach((m) => {
        if (slides.length >= 4 || !m || m.type !== 'video') return;
        const url = m.url || m.uri;
        if (!url || slides.some((s) => s.url === url)) return;
        slides.push({
          id: `${event.id}-video-${slides.length}`,
          type: 'video',
          url,
          eventId: event.id,
          badge: event.category,
          title: event.title,
          subtitle: eventLocation(event),
        });
      });
    });
    if (slides.length) return slides;
    return SEED_SLIDES.filter((s) => s.type === 'video').map((s) => ({
      ...s,
      subtitle: s.subtitle || '',
    }));
  }, [ranked]);

  const matchLabel = (event) => {
    const names = matchedInterestNames(event, interests);
    return names.length ? `For you · ${names[0]}` : '';
  };

  const toggleFavorite = async (event) => {
    if (!user) return;
    const isFav = favorites.includes(event.id);
    try {
      await toggleListField(user.uid, 'favoriteEventIds', event.id, !isFav);
    } catch (e) {
      // Keep the UI calm; the list updates again on the next profile change.
    }
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  if (loading) return <Loading label="Finding events for you..." />;

  return (
    <Screen style={{ paddingBottom: 12 }}>
      <View style={styles.topRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.helloSmall}>Good to see you</Text>
          <Text style={styles.hello}>Hello, {firstName}</Text>
          <Text style={styles.subhello}>What do you want to experience today?</Text>
        </View>
        <TouchableOpacity
          onPress={() => router.push('/notifications')}
          hitSlop={8}
          style={styles.bellBtn}
          accessibilityLabel="Notifications"
        >
          <Ionicons name="notifications-outline" size={22} color={colors.text} />
          {unreadCount > 0 ? (
            <View style={styles.bellBadge}>
              <Text style={styles.bellBadgeText}>{unreadCount > 9 ? '9+' : unreadCount}</Text>
            </View>
          ) : null}
        </TouchableOpacity>
        <TouchableOpacity onPress={() => router.push('/profile')} hitSlop={8}>
          <Avatar name={displayName || 'U'} uri={profile?.photoURL} size={46} />
        </TouchableOpacity>
      </View>

      <Pressable style={styles.search} onPress={() => router.push('/discover')}>
        <Ionicons name="search" size={18} color={colors.muted} />
        <Text style={{ color: colors.muted, marginLeft: 8, flex: 1 }}>Search events, cities, topics...</Text>
        <Ionicons name="options-outline" size={18} color={colors.primary} />
      </Pressable>

      <View style={{ marginTop: 16 }}>
        <PhotoHero
          slides={photoSlides}
          colors={colors}
          styles={styles}
          onPress={(id) => router.push(`/event/${id}`)}
        />
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ marginTop: 18, marginBottom: 4 }}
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

      {!interests.length ? (
        <TouchableOpacity style={styles.tuneCard} activeOpacity={0.9} onPress={() => router.push('/profile')}>
          <View style={styles.tuneIcon}>
            <Ionicons name="sparkles-outline" size={18} color={colors.primary} />
          </View>
          <View style={{ flex: 1, marginLeft: 10 }}>
            <Text style={styles.tuneTitle}>Make this feed yours</Text>
            <Text style={styles.tuneText}>Pick your interests and hobbies. Matching events will show first.</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.primary} />
        </TouchableOpacity>
      ) : null}

      {interests.length && recommended.length ? (
        <>
          <SectionHeader
            title="Recommended for you"
            actionLabel="See all"
            onAction={() => router.push('/discover')}
          />
          <Text style={styles.sectionHint}>
            Based on your interests: {interests.slice(0, 3).join(', ')}
            {interests.length > 3 ? ` +${interests.length - 3} more` : ''}
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ marginHorizontal: -18 }}
            contentContainerStyle={{ paddingHorizontal: 18 }}
          >
            {recommended.map((event) => (
              <EventCard
                key={event.id}
                event={event}
                matchLabel={matchLabel(event)}
                compact
                isFavorite={favorites.includes(event.id)}
                onToggleFavorite={() => toggleFavorite(event)}
                onPress={() => router.push(`/event/${event.id}`)}
              />
            ))}
          </ScrollView>
        </>
      ) : (
        <>
          <SectionHeader
            title="Upcoming events"
            actionLabel="See all"
            onAction={() => router.push('/discover')}
          />
          {ranked.length === 0 ? (
            <EmptyState icon="calendar-outline" title="No events yet" message="Create the first event in your area." />
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ marginHorizontal: -18 }}
              contentContainerStyle={{ paddingHorizontal: 18 }}
            >
              {ranked.slice(0, 6).map((event) => (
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
        </>
      )}

      <View style={{ marginTop: 22 }}>
        <SectionHeader
          title="Videos from events"
          actionLabel="Browse"
          onAction={() => router.push('/discover')}
        />
        <Text style={styles.sectionHint}>See the vibe before you go. Tap a video to open the event.</Text>
        <MediaCarousel
          slides={videoSlides}
          height={214}
          onPressSlide={(slide) => slide?.eventId && router.push(`/event/${slide.eventId}`)}
        />
      </View>

      {interests.length && recommended.length && moreEvents.length ? (
        <>
          <SectionHeader
            title="More to explore"
            actionLabel="See all"
            onAction={() => router.push('/discover')}
          />
          <Text style={styles.sectionHint}>Other events people are checking out this week.</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ marginHorizontal: -18 }}
            contentContainerStyle={{ paddingHorizontal: 18 }}
          >
            {moreEvents.map((event) => (
              <EventCard
                key={event.id}
                event={event}
                matchLabel={matchLabel(event)}
                compact
                isFavorite={favorites.includes(event.id)}
                onToggleFavorite={() => toggleFavorite(event)}
                onPress={() => router.push(`/event/${event.id}`)}
              />
            ))}
          </ScrollView>
        </>
      ) : null}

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
    bellBtn: {
      width: 42,
      height: 42,
      borderRadius: radius.pill,
      backgroundColor: colors.card,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: colors.border,
      marginRight: 10,
    },
    bellBadge: {
      position: 'absolute',
      top: 4,
      right: 4,
      minWidth: 16,
      height: 16,
      paddingHorizontal: 3,
      borderRadius: 8,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    bellBadgeText: { color: '#fff', fontSize: 9, fontWeight: '800' },
    helloSmall: { fontSize: 11, fontWeight: '700', color: colors.primary, letterSpacing: 0.8, textTransform: 'uppercase', marginBottom: 2 },
    hello: { fontSize: 26, fontWeight: '800', color: colors.text },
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
    heroCard: {
      backgroundColor: '#0f0b24',
      borderRadius: radius.lg,
      overflow: 'hidden',
      ...shadow,
    },
    heroMedia: {
      height: 300,
      backgroundColor: '#0f0b24',
      position: 'relative',
      justifyContent: 'flex-end',
    },
    heroImage: { width: '100%', height: '100%' },
    heroOverlay: { padding: 16 },
    heroDots: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 10,
      flexDirection: 'row',
      justifyContent: 'center',
      alignItems: 'center',
    },
    heroDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      marginHorizontal: 3,
      backgroundColor: 'rgba(255,255,255,0.5)',
    },
    heroDotActive: { width: 18, backgroundColor: '#fff' },
    heroCounter: {
      position: 'absolute',
      top: 12,
      right: 12,
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: 'rgba(0,0,0,0.55)',
      borderRadius: radius.pill,
      paddingHorizontal: 9,
      paddingVertical: 4,
    },
    heroCounterText: { color: '#fff', fontSize: 11, fontWeight: '700', marginLeft: 4 },
    heroBadgeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
    heroBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      backgroundColor: 'rgba(255,255,255,0.18)',
      borderRadius: radius.pill,
      paddingHorizontal: 10,
      paddingVertical: 4,
    },
    heroBadgeDot: { width: 6, height: 6, borderRadius: 3, marginRight: 6 },
    heroBadgeText: { fontSize: 11, fontWeight: '700', color: '#fff' },
    heroPrice: { fontSize: 15, fontWeight: '800', color: '#fff' },
    heroTitle: { fontSize: 21, fontWeight: '800', color: '#fff', lineHeight: 27 },
    heroMetaRow: { flexDirection: 'row', alignItems: 'center', marginTop: 6 },
    heroMeta: { flex: 1, fontSize: 12, color: 'rgba(255,255,255,0.8)', marginLeft: 4 },
    heroFoot: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 12,
      paddingTop: 12,
      borderTopWidth: 1,
      borderTopColor: 'rgba(255,255,255,0.18)',
    },
    heroDateRow: { flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 10 },
    heroDate: { flex: 1, fontSize: 12, fontWeight: '600', color: '#fff', marginLeft: 5 },
    heroCta: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: '#fff',
      borderRadius: radius.pill,
      paddingHorizontal: 12,
      paddingVertical: 7,
    },
    heroCtaText: { color: '#18181B', fontSize: 12, fontWeight: '700', marginRight: 4 },
    cat: { alignItems: 'center', marginRight: 16, width: 68 },
    catIcon: {
      width: 58,
      height: 58,
      borderRadius: 29,
      overflow: 'hidden',
      marginBottom: 6,
      borderWidth: 1.5,
      borderColor: colors.border,
      backgroundColor: colors.soft,
    },
    catShade: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(12,10,30,0.18)' },
    catText: { fontSize: 12, fontWeight: '600', color: colors.text },
    statsRow: { flexDirection: 'row', marginTop: 14, marginBottom: 4 },
    tuneCard: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.soft,
      borderRadius: radius.lg,
      padding: 12,
      marginTop: 14,
      marginBottom: 4,
    },
    tuneIcon: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: colors.card,
      alignItems: 'center',
      justifyContent: 'center',
    },
    tuneTitle: { fontSize: 14, fontWeight: '800', color: colors.text },
    tuneText: { fontSize: 12, color: colors.muted, marginTop: 2, lineHeight: 16 },
    statBox: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.card,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      paddingVertical: 9,
      paddingHorizontal: 10,
      marginRight: 8,
    },
    statValue: { fontSize: 14, fontWeight: '800', color: colors.text, marginLeft: 5 },
    statLabel: { fontSize: 10, color: colors.muted, marginLeft: 4, fontWeight: '600' },
    sectionHint: { fontSize: 12, color: colors.muted, lineHeight: 17, marginTop: -6, marginBottom: 12 },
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
