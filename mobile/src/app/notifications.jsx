import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Switch, Image } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Notice } from '../components/ui';
import { useColors } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { radius, shadow } from '../theme';
import {
  subscribeNotifications, markNotificationRead, subscribeEvents,
} from '../lib/api';
import { timeAgo, toDate, formatDate, formatTime } from '../lib/format';
import { buildReminders } from '../lib/reminders';
import {
  remindersAreOn, enableReminders, disableReminders, syncEventReminders,
} from '../lib/remindersNative';

function iconFor(type) {
  if (type === 'chat_request' || type === 'chat_accepted' || type === 'chat_message') return 'chatbubble-ellipses-outline';
  if (type === 'registration') return 'ticket-outline';
  return 'notifications-outline';
}

export default function NotificationsScreen() {
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const router = useRouter();
  const { user, profile } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [events, setEvents] = useState([]);
  const [remindersOn, setRemindersOn] = useState(false);
  const [reminderMessage, setReminderMessage] = useState({ type: 'success', message: '' });
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user) return undefined;
    return subscribeNotifications(user.uid, setNotifications);
  }, [user]);

  useEffect(() => {
    if (!user) return undefined;
    return subscribeEvents(setEvents, undefined, user.uid);
  }, [user]);

  useEffect(() => {
    let alive = true;
    remindersAreOn().then((on) => {
      if (alive) setRemindersOn(on);
    });
    return () => {
      alive = false;
    };
  }, []);

  const unread = notifications.filter((n) => !n.read).length;

  const reminders = useMemo(
    () =>
      buildReminders(events, {
        savedIds: profile?.favoriteEventIds || [],
        goingIds: profile?.rsvpEventIds || [],
      }).filter((r) => r.triggerAt.getTime() > Date.now()),
    [events, profile?.favoriteEventIds, profile?.rsvpEventIds]
  );

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  const openNotification = async (item) => {
    if (!item.read) markNotificationRead(item.id).catch(() => {});
    if (item.conversationId) router.push(`/chat/${item.conversationId}`);
    else if (item.eventId) router.push(`/event/${item.eventId}`);
  };

  const markAllRead = async () => {
    const list = notifications.filter((n) => !n.read);
    await Promise.all(list.map((n) => markNotificationRead(n.id).catch(() => {})));
  };

  const handleToggleReminders = async (next) => {
    setReminderMessage({ type: 'success', message: '' });
    if (!next) {
      await disableReminders();
      setRemindersOn(false);
      setReminderMessage({ type: 'success', message: 'Reminders are off.' });
      return;
    }
    const result = await enableReminders();
    setReminderMessage({ type: result.ok ? 'success' : 'error', message: result.message });
    if (result.ok) {
      setRemindersOn(true);
      await syncEventReminders(events, profile);
    }
  };

  return (
    <Screen>
      <View style={styles.headerRow}>
        <TouchableOpacity onPress={goBack} hitSlop={10} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.pageTitle}>Notifications</Text>
        <View style={{ flex: 1 }} />
        {unread > 0 ? (
          <TouchableOpacity onPress={markAllRead} hitSlop={8}>
            <Text style={styles.markAll}>Mark all read</Text>
          </TouchableOpacity>
        ) : null}
      </View>
      <Text style={styles.subtitle}>
        {unread > 0 ? `${unread} unread` : 'You are all caught up.'}
      </Text>

      {/* Event reminders */}
      <View style={styles.reminderCard}>
        <View style={styles.reminderHead}>
          <View style={styles.iconCircle}>
            <Ionicons name="alarm-outline" size={20} color={colors.primary} />
          </View>
          <View style={{ flex: 1, marginLeft: 10 }}>
            <Text style={styles.cardTitle}>Event reminders</Text>
            <Text style={styles.cardText}>
              Get a reminder 1 day and 1 hour before events you saved or RSVP'd to.
            </Text>
          </View>
          <Switch
            value={remindersOn}
            onValueChange={handleToggleReminders}
            trackColor={{ true: colors.primary, false: '#D1D5DB' }}
          />
        </View>
        {reminderMessage.message ? (
          <View style={{ marginTop: 10 }}>
            <Notice
              type={reminderMessage.type}
              message={reminderMessage.message}
              onClose={() => setReminderMessage({ type: 'success', message: '' })}
            />
          </View>
        ) : null}
        {remindersOn && reminders.length > 0 ? (
          <View style={styles.upcomingBox}>
            {reminders.map((r, i) => (
              <TouchableOpacity
                key={r.id}
                style={[styles.reminderRow, i > 0 && { borderTopWidth: 1, borderTopColor: colors.border }]}
                onPress={() => router.push(`/event/${r.eventId}`)}
                activeOpacity={0.8}
              >
                <Ionicons name="calendar-outline" size={16} color={colors.primary} />
                <View style={{ flex: 1, marginLeft: 8 }}>
                  <Text style={styles.reminderEvent} numberOfLines={1}>{r.eventTitle}</Text>
                  <Text style={styles.reminderWhen}>
                    {r.label} · {formatDate(r.triggerAt, { day: 'numeric', month: 'short' })} · {formatTime(r.triggerAt)}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={colors.muted} />
              </TouchableOpacity>
            ))}
          </View>
        ) : null}
        {!remindersOn ? (
          <Text style={styles.hint}>
            Turn this on to get reminders on this phone, even when the app is closed. Save an event or RSVP to add reminders.
          </Text>
        ) : null}
      </View>

      {error ? <Notice type="error" message={error} onClose={() => setError('')} /> : null}

      {/* Notification list */}
      {notifications.length === 0 ? (
        <View style={styles.emptyBox}>
          <Ionicons name="notifications-off-outline" size={34} color={colors.border} />
          <Text style={styles.emptyTitle}>No notifications yet</Text>
          <Text style={styles.emptyText}>
            Chat requests, accepted chats and RSVP updates will show here.
          </Text>
        </View>
      ) : (
        <View style={styles.listCard}>
          {notifications.map((item, i) => (
            <TouchableOpacity
              key={item.id}
              style={[
                styles.notifRow,
                i > 0 && { borderTopWidth: 1, borderTopColor: colors.border },
                !item.read && { backgroundColor: colors.soft },
              ]}
              onPress={() => openNotification(item)}
              activeOpacity={0.8}
            >
              {item.actorPhoto ? (
                <Image source={{ uri: item.actorPhoto }} style={styles.avatar} />
              ) : (
                <View style={styles.iconCircle}>
                  <Ionicons name={iconFor(item.type)} size={18} color={colors.primary} />
                </View>
              )}
              <View style={{ flex: 1, marginLeft: 10 }}>
                <Text style={[styles.notifText, !item.read && { fontWeight: '700' }]}>
                  {item.message || 'New notification'}
                </Text>
                <Text style={styles.notifTime}>{timeAgo(toDate(item.createdAt))}</Text>
              </View>
              {!item.read ? <View style={styles.unreadDot} /> : null}
            </TouchableOpacity>
          ))}
        </View>
      )}
      <View style={{ height: 24 }} />
    </Screen>
  );
}

const createStyles = (colors) =>
  StyleSheet.create({
    headerRow: { flexDirection: 'row', alignItems: 'center', marginTop: 6, marginBottom: 4 },
    backBtn: {
      width: 36,
      height: 36,
      borderRadius: radius.pill,
      backgroundColor: colors.card,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: colors.border,
      marginRight: 8,
    },
    pageTitle: { fontSize: 20, fontWeight: '800', color: colors.text },
    markAll: { fontSize: 12, fontWeight: '700', color: colors.primary },
    subtitle: { fontSize: 13, color: colors.muted, marginBottom: 14 },
    reminderCard: {
      backgroundColor: colors.card,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 14,
      marginBottom: 14,
      ...shadow,
    },
    reminderHead: { flexDirection: 'row', alignItems: 'center' },
    cardTitle: { fontSize: 14, fontWeight: '700', color: colors.text },
    cardText: { fontSize: 12, color: colors.muted, marginTop: 2, lineHeight: 17 },
    hint: { fontSize: 12, color: colors.muted, marginTop: 10, lineHeight: 17 },
    upcomingBox: {
      marginTop: 12,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      paddingTop: 4,
    },
    reminderRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 9 },
    reminderEvent: { fontSize: 13, fontWeight: '600', color: colors.text },
    reminderWhen: { fontSize: 11, color: colors.muted, marginTop: 1 },
    iconCircle: {
      width: 38,
      height: 38,
      borderRadius: radius.pill,
      backgroundColor: colors.soft,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
    },
    avatar: { width: 38, height: 38, borderRadius: radius.pill },
    listCard: {
      backgroundColor: colors.card,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      overflow: 'hidden',
    },
    notifRow: { flexDirection: 'row', alignItems: 'center', padding: 12 },
    notifText: { fontSize: 13, color: colors.text, fontWeight: '500', lineHeight: 18 },
    notifTime: { fontSize: 11, color: colors.muted, marginTop: 2 },
    unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary, marginLeft: 8 },
    emptyBox: {
      backgroundColor: colors.card,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      paddingVertical: 34,
      paddingHorizontal: 20,
    },
    emptyTitle: { fontSize: 14, fontWeight: '700', color: colors.text, marginTop: 10 },
    emptyText: { fontSize: 12, color: colors.muted, marginTop: 4, textAlign: 'center', lineHeight: 17 },
  });
