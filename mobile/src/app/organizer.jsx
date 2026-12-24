import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Image,
} from 'react-native';
import { Text } from '../components/Type';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Button, Avatar, Notice, Loading, EmptyState, SectionHeader } from '../components/ui';
import { useColors } from '../context/ThemeContext';
import { radius, shadow } from '../theme';
import {
  subscribeEvents, subscribeOrganizerRegistrations, subscribeNotifications, markNotificationRead,
  undoCheckInRegistration,
  isVerifiedOrganizer, EVENT_STATUS_LABEL,
} from '../lib/api';
import { formatDateLong, formatPrice, timeAgo } from '../lib/format';
import { coverFor } from '../lib/catalog';
import { useAuth } from '../context/AuthContext';

const STATUS_TONE = { published: 'success', pending: 'warning', rejected: 'danger' };

export default function OrganizerDashboardScreen() {
  const router = useRouter();
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { user, profile, displayName } = useAuth();
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [registrations, setRegistrations] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [error, setError] = useState('');

  const undoCheckIn = async (eventId, uid, name = '') => {
    setError('');
    try {
      await undoCheckInRegistration(eventId, uid);
    } catch (e) {
      setError(
        e?.code === 'permission-denied'
          ? 'You can only change check-ins for your own events.'
          : `Could not undo the check-in for ${name || 'this guest'}. Try again.`
      );
    }
  };

  const organizer = profile?.role === 'organizer' || profile?.role === 'admin';
  const verified = isVerifiedOrganizer(profile);

  useEffect(() => {
    if (!user) return undefined;
    return subscribeEvents((list) => {
      setEvents(list);
      setLoading(false);
    }, undefined, user.uid);
  }, [user]);

  const hosted = useMemo(
    () => events.filter((e) => e.createdBy && e.createdBy === user?.uid).sort((a, b) => new Date(b.dateISO) - new Date(a.dateISO)),
    [events, user]
  );
  const eventIds = useMemo(() => hosted.map((e) => e.id), [hosted]);

  useEffect(() => subscribeOrganizerRegistrations(eventIds, setRegistrations), [eventIds.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!user) return undefined;
    return subscribeNotifications(user.uid, setNotifications);
  }, [user]);

  const stats = useMemo(() => {
    const byEvent = {};
    hosted.forEach((e) => {
      byEvent[e.id] = { total: 0, checkedIn: 0, recent: [] };
    });
    registrations.forEach((r) => {
      if (!byEvent[r.eventId]) byEvent[r.eventId] = { total: 0, checkedIn: 0, recent: [] };
      byEvent[r.eventId].total += 1;
      if (r.checkedInAt) byEvent[r.eventId].checkedIn += 1;
      if (byEvent[r.eventId].recent.length < 5) byEvent[r.eventId].recent.push(r);
    });
    return byEvent;
  }, [hosted, registrations]);

  const totalRegistrations = registrations.length;
  const totalCheckedIn = registrations.filter((r) => r.checkedInAt).length;
  const totalPublished = hosted.filter((e) => e.status === 'published').length;
  const totalPending = hosted.filter((e) => e.status === 'pending').length;
  // Money from tickets that were paid through the checkout.
  const paidSales = registrations.reduce((sum, r) => sum + (Number(r.payment?.amount) || 0), 0);
  const unread = notifications.filter((n) => !n.read).length;

  if (loading) return <Loading label="Loading your dashboard..." />;

  if (!organizer) {
    return (
      <Screen>
        <View style={styles.headerRow}>
          <TouchableOpacity onPress={() => router.back()} hitSlop={10}>
            <Ionicons name="arrow-back" size={22} color={colors.text} />
          </TouchableOpacity>
          <Text style={styles.pageTitle}>Organizer dashboard</Text>
        </View>
        <EmptyState
          icon="shield-outline"
          title="This dashboard is for organizers"
          message="Switch to an organizer account and complete verification to host events and track attendees."
          action={<Button title="Become an organizer" small style={{ marginTop: 14 }} onPress={() => router.push('/organizer-verify')} />}
        />
      </Screen>
    );
  }

  const toneColor = { success: colors.success, warning: '#F59E0B', danger: colors.danger };

  return (
    <Screen>
      <View style={styles.headerRow}>
        <TouchableOpacity onPress={() => router.back()} hitSlop={10}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.pageTitle}>Organizer dashboard</Text>
      </View>
      <Text style={styles.subtitle}>Welcome, {displayName}. Track registrations and event review status.</Text>

      {!verified ? (
        <View style={styles.verifyCard}>
          <Ionicons name="shield-checkmark-outline" size={22} color={colors.primary} />
          <View style={{ flex: 1, marginLeft: 10 }}>
            <Text style={styles.verifyTitle}>
              {profile?.organizerStatus === 'pending' ? 'Verification under review' : 'Verification needed'}
            </Text>
            <Text style={styles.verifyText}>
              {profile?.organizerStatus === 'pending'
                ? 'You can create events once our team approves your verification.'
                : 'Verify your identity to create events.'}
            </Text>
          </View>
          <TouchableOpacity onPress={() => router.push('/organizer-verify')} hitSlop={8}>
            <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 12 }}>Open</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <Notice type="error" message={error} onClose={() => setError('')} />

      <View style={styles.statsGrid}>
        <Stat styles={styles} colors={colors} icon="people-outline" label="Registrations" value={totalRegistrations} />
        <Stat styles={styles} colors={colors} icon="qr-code-outline" label="Checked in" value={totalCheckedIn} />
        <Stat styles={styles} colors={colors} icon="calendar-outline" label="Published" value={totalPublished} />
        <Stat styles={styles} colors={colors} icon="time-outline" label="In review" value={totalPending} />
        <Stat styles={styles} colors={colors} icon="trending-up-outline" label="Paid sales" value={paidSales ? formatPrice(paidSales) : '₦0'} />
      </View>

      <Button title="Scan tickets" icon="qr-code-outline" variant="outline" onPress={() => router.push('/scan')} style={{ marginBottom: 8 }} />
      {verified ? (
        <Button title="Create event" icon="add-circle-outline" onPress={() => router.push('/create-event')} style={{ marginBottom: 8 }} />
      ) : null}

      <SectionHeader title="Your events" />
      {hosted.length === 0 ? (
        <Text style={styles.muted}>You have not created an event yet.</Text>
      ) : (
        hosted.map((event) => {
          const s = stats[event.id] || { total: 0, checkedIn: 0, recent: [] };
          const tone = toneColor[STATUS_TONE[event.status]] || colors.muted;
          return (
            <TouchableOpacity key={event.id} style={styles.card} activeOpacity={0.9} onPress={() => router.push(`/event/${event.id}`)}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Image
                  source={{ uri: event.coverImage || coverFor(event.category) }}
                  style={styles.thumb}
                  resizeMode="cover"
                />
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={styles.cardTitle} numberOfLines={1}>{event.title}</Text>
                  <Text style={styles.cardMeta} numberOfLines={1}>{formatDateLong(event.dateISO)} · {formatPrice(event.price)}</Text>
                  <Text style={{ color: tone, fontWeight: '700', fontSize: 12, marginTop: 4 }}>
                    {EVENT_STATUS_LABEL[event.status] || event.status}
                  </Text>
                </View>
                <View style={{ alignItems: 'center', marginLeft: 8 }}>
                  <Text style={styles.count}>{s.total}</Text>
                  <Text style={styles.countLabel}>registered</Text>
                  <Text style={{ fontSize: 10, color: colors.success, fontWeight: '700', marginTop: 2 }}>
                    {s.checkedIn} checked in
                  </Text>
                </View>
              </View>
              {event.status === 'rejected' && event.reviewNote ? (
                <Text style={styles.note}>Reviewer note: {event.reviewNote}</Text>
              ) : null}
              {event.status === 'pending' ? (
                <Text style={styles.note}>Waiting for the review team. Not visible to the public yet.</Text>
              ) : null}
              {s.recent.length > 0 ? (
                <View style={styles.attendees}>
                  <Text style={styles.attendeesTitle}>Latest attendees</Text>
                  {s.recent.map((r) => (
                    <View key={r.id} style={styles.attendeeRow}>
                      <Avatar name={r.userName || 'U'} uri={r.userPhoto} size={30} />
                      <View style={{ flex: 1, marginLeft: 8 }}>
                        <Text style={styles.attendeeName} numberOfLines={1}>{r.userName || 'EventPadi user'}</Text>
                        <Text style={styles.attendeeMeta} numberOfLines={1}>{r.userEmail || ''}</Text>
                      </View>
                      {r.checkedInAt ? (
                        <Text style={{ fontSize: 10, color: colors.success, fontWeight: '700', marginRight: 6 }}>
                          Checked in
                        </Text>
                      ) : null}
                      {r.checkedInAt ? (
                        <TouchableOpacity
                          onPress={() => undoCheckIn(r.eventId, r.uid, r.userName)}
                          activeOpacity={0.8}
                          style={{ borderWidth: 1, borderColor: colors.primary, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3, marginRight: 6 }}
                        >
                          <Text style={{ fontSize: 10, color: colors.primary, fontWeight: '700' }}>Undo</Text>
                        </TouchableOpacity>
                      ) : null}
                      {r.payment ? (
                        <Text style={{ fontSize: 10, color: colors.success, fontWeight: '700', marginRight: 6 }}>
                          Paid
                        </Text>
                      ) : null}
                      <Text style={styles.attendeeMeta}>{r.createdAt ? timeAgo(r.createdAt) : 'Just now'}</Text>
                    </View>
                  ))}
                  {s.total > s.recent.length ? (
                    <Text style={styles.muted}>and {s.total - s.recent.length} more attendees.</Text>
                  ) : null}
                </View>
              ) : (
                <Text style={styles.note}>No registrations yet.</Text>
              )}
            </TouchableOpacity>
          );
        })
      )}

      <SectionHeader title={`Notifications${unread ? ` (${unread} new)` : ''}`} />
      {notifications.length === 0 ? (
        <Text style={styles.muted}>When someone reserves a spot for your event, you will see it here.</Text>
      ) : (
        <View style={styles.card}>
          {notifications.slice(0, 20).map((n, i) => (
            <TouchableOpacity
              key={n.id}
              style={[styles.notifRow, i > 0 && { borderTopWidth: 1, borderTopColor: colors.border }]}
              onPress={() => !n.read && markNotificationRead(n.id).catch(() => setError('Could not update the notification.'))}
              activeOpacity={0.8}
            >
              <View style={[styles.dot, { backgroundColor: n.read ? colors.border : colors.primary }]} />
              <View style={{ flex: 1, marginLeft: 8 }}>
                <Text style={{ fontSize: 13, color: colors.text, fontWeight: n.read ? '500' : '700' }}>
                  {n.message || `${n.actorName || 'Someone'} registered for your event.`}
                </Text>
                <Text style={{ fontSize: 11, color: colors.muted, marginTop: 2 }}>{timeAgo(n.createdAt)}</Text>
              </View>
            </TouchableOpacity>
          ))}
        </View>
      )}
      <View style={{ height: 20 }} />
    </Screen>
  );
}

function Stat({ styles, colors, icon, label, value }) {
  return (
    <View style={styles.statCard}>
      <Ionicons name={icon} size={18} color={colors.primary} />
      <Text style={styles.statValue} numberOfLines={1}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const createStyles = (colors) =>
  StyleSheet.create({
    headerRow: { flexDirection: 'row', alignItems: 'center', marginTop: 6, marginBottom: 6 },
    pageTitle: { fontSize: 20, fontWeight: '800', color: colors.text, marginLeft: 10 },
    subtitle: { fontSize: 13, color: colors.muted, marginBottom: 14, lineHeight: 19 },
    verifyCard: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.card,
      borderRadius: radius.md,
      padding: 12,
      marginBottom: 12,
      borderWidth: 1,
      borderColor: colors.border,
    },
    verifyTitle: { fontSize: 14, fontWeight: '700', color: colors.text },
    verifyText: { fontSize: 12, color: colors.muted, marginTop: 2 },
    statsGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginBottom: 12 },
    statCard: {
      width: '48%',
      backgroundColor: colors.card,
      borderRadius: radius.md,
      padding: 12,
      marginBottom: 10,
      borderWidth: 1,
      borderColor: colors.border,
      ...shadow,
    },
    statValue: { fontSize: 20, fontWeight: '800', color: colors.text, marginTop: 6 },
    statLabel: { fontSize: 11, color: colors.muted, marginTop: 2 },
    muted: { fontSize: 13, color: colors.muted, lineHeight: 19, marginBottom: 10 },
    card: {
      backgroundColor: colors.card,
      borderRadius: radius.lg,
      padding: 14,
      marginBottom: 12,
      borderWidth: 1,
      borderColor: colors.border,
      ...shadow,
    },
    thumb: { width: 52, height: 52, borderRadius: radius.sm },
    cardTitle: { fontSize: 15, fontWeight: '800', color: colors.text },
    cardMeta: { fontSize: 12, color: colors.muted, marginTop: 3 },
    count: { fontSize: 20, fontWeight: '800', color: colors.primary },
    countLabel: { fontSize: 10, color: colors.muted },
    note: { fontSize: 12, color: colors.muted, marginTop: 10, lineHeight: 17 },
    attendees: { marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.border },
    attendeesTitle: { fontSize: 11, fontWeight: '700', color: colors.muted, textTransform: 'uppercase', marginBottom: 6 },
    attendeeRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 5 },
    attendeeName: { fontSize: 13, fontWeight: '700', color: colors.text },
    attendeeMeta: { fontSize: 11, color: colors.muted },
    notifRow: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 10 },
    dot: { width: 8, height: 8, borderRadius: 4, marginTop: 5 },
  });
