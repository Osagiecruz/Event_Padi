import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
} from 'react-native';
import { Text, TextInput } from '../../components/Type';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Chip, EmptyState, Loading } from '../../components/ui';
import EventCard from '../../components/EventCard';
import { radius } from '../../theme';
import { useColors } from '../../context/ThemeContext';
import { subscribeEvents, toggleListField } from '../../lib/api';
import { CATEGORIES, CITIES, WHEN_FILTERS, matchesWhen, sortByInterests } from '../../lib/catalog';
import { useAuth } from '../../context/AuthContext';

export default function DiscoverScreen() {
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const router = useRouter();
  const params = useLocalSearchParams();
  const { user, profile } = useAuth();
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [when, setWhen] = useState('any');
  const [city, setCity] = useState('All Cities');
  const [freeOnly, setFreeOnly] = useState(false);
  const [onlineOnly, setOnlineOnly] = useState(false);

  useEffect(() => {
    if (params.category && typeof params.category === 'string') {
      setCategory(params.category);
    }
  }, [params.category]);

  useEffect(() => subscribeEvents((list) => {
    setEvents(list);
    setLoading(false);
  }), []);

  const favorites = profile?.favoriteEventIds || [];

  const interests = useMemo(() => profile?.interests || [], [profile?.interests]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = events.filter((event) => {
      if (category !== 'All' && event.category !== category) return false;
      if (!matchesWhen(event.dateISO, when)) return false;
      if (city !== 'All Cities') {
        if (city === 'Online' ? !event.isOnline : event.city !== city) return false;
      }
      if (freeOnly && Number(event.price) !== 0) return false;
      if (onlineOnly && !event.isOnline) return false;
      if (q) {
        const haystack = `${event.title} ${event.city} ${event.venue} ${event.category} ${event.description}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
    // Matching interests come first. Every other event stays in the list too.
    return sortByInterests(list, interests);
  }, [events, search, category, when, city, freeOnly, onlineOnly, interests]);

  const hasFilters = search || category !== 'All' || when !== 'any' || city !== 'All Cities' || freeOnly || onlineOnly;
  const clearFilters = () => {
    setSearch('');
    setCategory('All');
    setWhen('any');
    setCity('All Cities');
    setFreeOnly(false);
    setOnlineOnly(false);
  };

  const toggleFavorite = async (event) => {
    if (!user) return;
    try {
      await toggleListField(user.uid, 'favoriteEventIds', event.id, !favorites.includes(event.id));
    } catch (e) {}
  };

  if (loading) return <Loading label="Loading events..." />;

  return (
    <Screen>
      <View style={styles.headRow}>
        <View>
          <Text style={styles.title}>Discover</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text style={styles.subtitle}>{filtered.length} events for you</Text>
            {hasFilters ? (
              <TouchableOpacity onPress={clearFilters} hitSlop={8}>
                <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 12, marginLeft: 10 }}>Clear filters</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>
        <TouchableOpacity style={styles.addBtn} onPress={() => router.push('/create-event')}>
          <Ionicons name="add" size={18} color="#fff" />
          <Text style={{ color: '#fff', fontWeight: '700', marginLeft: 4 }}>Host</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.searchWrap}>
        <Ionicons name="search" size={18} color={colors.muted} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search by name, city or topic"
          placeholderTextColor="#9CA3AF"
          style={styles.searchInput}
        />
        {search ? (
          <TouchableOpacity onPress={() => setSearch('')} hitSlop={8}>
            <Ionicons name="close-circle" size={18} color={colors.muted} />
          </TouchableOpacity>
        ) : null}
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 14 }}>
        {CATEGORIES.map((c) => (
          <Chip key={c.name} label={c.name} active={category === c.name} onPress={() => setCategory(c.name)} />
        ))}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        {WHEN_FILTERS.map((w) => (
          <Chip key={w.key} label={w.label} active={when === w.key} onPress={() => setWhen(w.key)} />
        ))}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        {CITIES.map((c) => (
          <Chip key={c} label={c} active={city === c} onPress={() => setCity(c)} />
        ))}
      </ScrollView>

      <View style={{ flexDirection: 'row', marginBottom: 12, marginTop: 2 }}>
        <Chip label="Free only" active={freeOnly} onPress={() => setFreeOnly(!freeOnly)} />
        <Chip label="Online only" active={onlineOnly} onPress={() => setOnlineOnly(!onlineOnly)} />
      </View>

      {filtered.length === 0 ? (
        <EmptyState
          icon="search-outline"
          title="No events match your filters"
          message="Try a different category or city, or clear the search."
        />
      ) : (
        filtered.map((event) => (
          <EventCard
            key={event.id}
            event={event}
            isFavorite={favorites.includes(event.id)}
            onToggleFavorite={() => toggleFavorite(event)}
            onPress={() => router.push(`/event/${event.id}`)}
          />
        ))
      )}
    </Screen>
  );
}

const createStyles = (colors) =>
  StyleSheet.create({
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6, marginBottom: 14 },
  title: { fontSize: 26, fontWeight: '800', color: colors.text },
  subtitle: { fontSize: 13, color: colors.muted, marginTop: 3 },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: radius.md,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  searchInput: { flex: 1, paddingVertical: 12, marginLeft: 8, fontSize: 14, color: colors.text },
});
