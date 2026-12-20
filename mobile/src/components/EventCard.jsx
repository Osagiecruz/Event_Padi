import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useColors, radius, shadow, CATEGORY_COLORS  } from '../theme';
import { formatDate, formatPrice } from '../lib/format';
import { eventLocation } from '../lib/api';

export default function EventCard({ event, onPress, onToggleFavorite, isFavorite, compact = false }) {
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const color = CATEGORY_COLORS[event.category] || colors.primary;
  const date = new Date(event.dateISO);

  return (
    <TouchableOpacity activeOpacity={0.9} onPress={onPress} style={[styles.card, compact && styles.compact]}>
      <View style={[styles.hero, { backgroundColor: color + '18' }]}>
        <Text style={{ fontSize: compact ? 34 : 46 }}>{event.emoji || '🎉'}</Text>
        <View style={styles.dateBadge}>
          <Text style={styles.dateDay}>{date.toLocaleDateString('en-GB', { day: '2-digit' })}</Text>
          <Text style={styles.dateMonth}>{date.toLocaleDateString('en-GB', { month: 'short' }).toUpperCase()}</Text>
        </View>
        {onToggleFavorite ? (
          <Pressable onPress={onToggleFavorite} hitSlop={10} style={styles.favBtn}>
            <Ionicons
              name={isFavorite ? 'heart' : 'heart-outline'}
              size={18}
              color={isFavorite ? colors.accent : colors.muted}
            />
          </Pressable>
        ) : null}
      </View>

      <View style={{ padding: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
          <View style={[styles.tag, { backgroundColor: color + '1A' }]}>
            <Text style={[styles.tagText, { color }]}>{event.category}</Text>
          </View>
          <Text style={{ marginLeft: 8, color: colors.muted, fontSize: 12 }}>
            {formatDate(event.dateISO, { day: 'numeric', month: 'short' })}
          </Text>
        </View>
        <Text style={styles.title} numberOfLines={2}>
          {event.title}
        </Text>
        <View style={styles.row}>
          <Ionicons name={event.isOnline ? 'videocam-outline' : 'location-outline'} size={14} color={colors.muted} />
          <Text style={styles.meta} numberOfLines={1}>
            {eventLocation(event)}
          </Text>
        </View>
        <View style={styles.footer}>
          <Text style={styles.price}>{formatPrice(event.price)}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Ionicons name="people-outline" size={14} color={colors.muted} />
            <Text style={[styles.meta, { marginLeft: 4 }]}>{event.attendees?.toLocaleString?.() || 0} going</Text>
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );
}

const createStyles = (colors) =>
  StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    overflow: 'hidden',
    marginBottom: 16,
    ...shadow,
  },
  compact: { width: 230, marginRight: 14, marginBottom: 0 },
  hero: {
    height: 108,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateBadge: {
    position: 'absolute',
    top: 10,
    left: 10,
    backgroundColor: '#fff',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 4,
    alignItems: 'center',
  },
  dateDay: { fontSize: 15, fontWeight: '800', color: colors.text, lineHeight: 17 },
  dateMonth: { fontSize: 9, fontWeight: '700', color: colors.muted },
  favBtn: {
    position: 'absolute',
    top: 10,
    right: 10,
    backgroundColor: '#fff',
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill },
  tagText: { fontSize: 11, fontWeight: '700' },
  title: { fontSize: 16, fontWeight: '800', color: colors.text, marginBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  meta: { fontSize: 12, color: colors.muted, marginLeft: 4, flexShrink: 1 },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  price: { fontSize: 15, fontWeight: '800', color: colors.primary },
});
