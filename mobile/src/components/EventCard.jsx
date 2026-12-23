import React, { useMemo } from 'react';
import {
  View,
  TouchableOpacity,
  StyleSheet,
  Pressable,
  Image,
} from 'react-native';
import { Text } from './Type';
import { Ionicons } from '@expo/vector-icons';
import { radius, shadow, CATEGORY_COLORS } from '../theme';
import { useColors } from '../context/ThemeContext';
import { formatDate, formatPrice } from '../lib/format';
import { eventLocation } from '../lib/api';
import { coverFor } from '../lib/catalog';

export default function EventCard({ event, onPress, onToggleFavorite, isFavorite, compact = false, matchLabel = '' }) {
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const color = CATEGORY_COLORS[event.category] || colors.primary;
  const date = new Date(event.dateISO);
  const cover = event.coverImage || event.media?.find((m) => m.type === 'image')?.url || coverFor(event.category);

  return (
    <TouchableOpacity activeOpacity={0.9} onPress={onPress} style={[styles.card, compact && styles.compact]}>
      <View style={styles.hero}>
        <Image source={{ uri: cover }} style={StyleSheet.absoluteFill} resizeMode="cover" />
        <View style={styles.heroShade} />
        <View style={styles.dateBadge}>
          <Text style={styles.dateDay}>{date.toLocaleDateString('en-GB', { day: '2-digit' })}</Text>
          <Text style={styles.dateMonth}>{date.toLocaleDateString('en-GB', { month: 'short' }).toUpperCase()}</Text>
        </View>
        {onToggleFavorite ? (
          <Pressable onPress={onToggleFavorite} hitSlop={10} style={styles.favBtn}>
            <Ionicons
              name={isFavorite ? 'heart' : 'heart-outline'}
              size={18}
              color={isFavorite ? colors.accent : '#18181B'}
            />
          </Pressable>
        ) : null}
        <View style={styles.catBadge}>
          <Text style={styles.catBadgeText}>{event.category}</Text>
        </View>
      </View>

      <View style={{ padding: 14 }}>
        {matchLabel ? (
          <View style={styles.matchPill}>
            <Ionicons name="sparkles" size={11} color={colors.primary} />
            <Text style={styles.matchText} numberOfLines={1}>
              {matchLabel}
            </Text>
          </View>
        ) : null}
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
          <Text style={styles.dateLine}>{formatDate(event.dateISO, { day: 'numeric', month: 'short' })}</Text>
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
    compact: { width: 236, marginRight: 14, marginBottom: 0 },
    hero: {
      height: 128,
      backgroundColor: colors.soft,
    },
    heroShade: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: 'rgba(12, 10, 30, 0.12)',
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
    dateDay: { fontSize: 15, fontWeight: '800', color: '#18181B', lineHeight: 17 },
    dateMonth: { fontSize: 9, fontWeight: '700', color: '#6B7280' },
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
    catBadge: {
      position: 'absolute',
      bottom: 10,
      left: 10,
      backgroundColor: 'rgba(12, 10, 30, 0.6)',
      borderRadius: radius.pill,
      paddingHorizontal: 10,
      paddingVertical: 4,
    },
    catBadgeText: { color: '#fff', fontSize: 11, fontWeight: '700' },
    matchPill: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      backgroundColor: colors.soft,
      borderRadius: radius.pill,
      paddingHorizontal: 8,
      paddingVertical: 3,
      marginBottom: 6,
      maxWidth: '100%',
    },
    matchText: { fontSize: 10, fontWeight: '700', color: colors.primary, marginLeft: 3, flexShrink: 1 },
    title: { fontSize: 16, fontWeight: '800', color: colors.text, marginBottom: 8 },
    row: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
    meta: { fontSize: 12, color: colors.muted, marginLeft: 4, flexShrink: 1 },
    footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    price: { fontSize: 15, fontWeight: '800', color: colors.primary },
    dateLine: { fontSize: 12, color: colors.muted, fontWeight: '600' },
  });
