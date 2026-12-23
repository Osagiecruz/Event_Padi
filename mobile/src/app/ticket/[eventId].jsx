import React, { useEffect, useMemo, useState } from 'react';
import { View, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { Text } from '../../components/Type';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Button, Loading, EmptyState } from '../../components/ui';
import { useColors } from '../../context/ThemeContext';
import { radius, shadow } from '../../theme';
import { subscribeEvents, subscribeRegistration, registrationId, eventLocation } from '../../lib/api';
import { formatDateLong, formatPrice, timeAgo } from '../../lib/format';
import { encodeQr } from '../../lib/qr';
import { ticketPayload, TICKET_CACHE_KEY } from '../../lib/ticketPass';
import { useAuth } from '../../context/AuthContext';

async function readCache() {
  try {
    const raw = await AsyncStorage.getItem(TICKET_CACHE_KEY);
    const data = raw ? JSON.parse(raw) : {};
    return data && typeof data === 'object' ? data : {};
  } catch {
    return {};
  }
}

// The ticket is saved on this device so it opens without internet at the door.
async function writeCached(record) {
  try {
    const all = await readCache();
    all[record.regId] = record;
    const keys = Object.keys(all).sort((a, b) =>
      String(all[b].savedAt || '').localeCompare(String(all[a].savedAt || ''))
    );
    keys.slice(50).forEach((k) => delete all[k]);
    await AsyncStorage.setItem(TICKET_CACHE_KEY, JSON.stringify(all));
  } catch {
    // Storage can be full. The live ticket still shows.
  }
}

export default function TicketScreen() {
  const { eventId } = useLocalSearchParams();
  const router = useRouter();
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { user } = useAuth();
  const [events, setEvents] = useState([]);
  const [eventsLoading, setEventsLoading] = useState(true);
  const [liveReg, setLiveReg] = useState(null);
  const [cached, setCached] = useState(null);
  const [cacheChecked, setCacheChecked] = useState(false);

  const regId = user && eventId ? registrationId(eventId, user.uid) : '';

  useEffect(() => {
    let active = true;
    if (!regId) {
      setCacheChecked(true);
      return undefined;
    }
    readCache().then((all) => {
      if (!active) return;
      setCached(all[regId] || null);
      setCacheChecked(true);
    });
    return () => {
      active = false;
    };
  }, [regId]);

  useEffect(
    () =>
      subscribeEvents(
        (list) => {
          setEvents(list);
          setEventsLoading(false);
        },
        undefined,
        user?.uid
      ),
    [user?.uid]
  );

  useEffect(() => {
    if (!eventId || !user) return undefined;
    return subscribeRegistration(eventId, user.uid, setLiveReg);
  }, [eventId, user]);

  const event = useMemo(() => events.find((e) => e.id === eventId), [events, eventId]);

  useEffect(() => {
    if (!liveReg || !regId) return;
    const summary = event
      ? {
          title: event.title || '',
          dateISO: event.dateISO || '',
          time: event.time || '',
          venue: event.venue || '',
          city: event.city || '',
          isOnline: !!event.isOnline,
          price: Number(event.price) || 0,
        }
      : cached?.event || null;
    const record = {
      regId,
      eventId,
      uid: user?.uid || '',
      userName: liveReg.userName || '',
      userEmail: liveReg.userEmail || '',
      ticketCode: liveReg.ticketCode || '',
      payment: liveReg.payment
        ? {
            amount: Number(liveReg.payment.amount) || 0,
            reference: liveReg.payment.reference || '',
          }
        : null,
      checkedInAt: liveReg.checkedInAt ? liveReg.checkedInAt.toISOString() : '',
      event: summary,
      savedAt: new Date().toISOString(),
    };
    writeCached(record);
    setCached(record);
  }, [liveReg, event, regId, eventId, user?.uid]); // eslint-disable-line react-hooks/exhaustive-deps

  const ticket = liveReg ? { ...(cached || {}), ...liveReg } : cached;

  const payload = ticket ? ticketPayload(eventId, ticket.uid || user?.uid || '', ticket.ticketCode || '') : '';
  const matrix = useMemo(() => {
    if (!payload) return null;
    try {
      return encodeQr(payload);
    } catch {
      return null;
    }
  }, [payload]);

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace(`/event/${eventId}`);
  };

  if (!ticket && (eventsLoading || !cacheChecked)) return <Loading label="Loading your ticket..." />;

  if (!ticket) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
        <View style={styles.topBar}>
          <TouchableOpacity onPress={goBack} hitSlop={10}>
            <Ionicons name="arrow-back" size={22} color={colors.text} />
          </TouchableOpacity>
          <Text style={styles.pageTitle}>Your ticket</Text>
        </View>
        <EmptyState
          icon="qr-code-outline"
          title="No ticket for this event"
          message="Reserve a spot or buy a ticket first. Then your ticket and QR code show here."
          action={
            <Button
              title="Open event"
              small
              style={{ marginTop: 14 }}
              onPress={() => router.replace(`/event/${eventId}`)}
            />
          }
        />
      </SafeAreaView>
    );
  }

  const eventInfo = event || ticket.event || {};
  const title = eventInfo.title || 'EventPadi event';
  const locationText = eventLocation(event || eventInfo);
  const checkedIn = !!ticket.checkedInAt;
  const checkedInDate = ticket.checkedInAt ? new Date(ticket.checkedInAt) : null;
  const paidAmount = ticket.payment ? Number(ticket.payment.amount) || 0 : 0;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={goBack} hitSlop={10}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.pageTitle}>Your ticket</Text>
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
        <Text style={styles.hint}>Show this QR code at the door.</Text>

        <View style={styles.card}>
          <View style={styles.hero}>
            <Text style={styles.heroLabel}>EventPadi ticket</Text>
            <Text style={styles.heroTitle}>{title}</Text>
            {eventInfo.dateISO ? (
              <View style={styles.heroRow}>
                <Ionicons name="calendar-outline" size={15} color="#fff" />
                <Text style={styles.heroText}>{formatDateLong(eventInfo.dateISO)}</Text>
              </View>
            ) : null}
            {eventInfo.time ? (
              <View style={styles.heroRow}>
                <Ionicons name="time-outline" size={15} color="#fff" />
                <Text style={styles.heroText}>{eventInfo.time}</Text>
              </View>
            ) : null}
            {locationText ? (
              <View style={styles.heroRow}>
                <Ionicons name="location-outline" size={15} color="#fff" />
                <Text style={styles.heroText}>{locationText}</Text>
              </View>
            ) : null}
          </View>

          <View style={{ padding: 18 }}>
            <View style={styles.attendeeRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>ATTENDEE</Text>
                <Text style={styles.attendeeName} numberOfLines={1}>
                  {ticket.userName || user?.displayName || 'EventPadi user'}
                </Text>
                {ticket.userEmail ? (
                  <Text style={styles.attendeeMeta} numberOfLines={1}>{ticket.userEmail}</Text>
                ) : null}
              </View>
              <View style={[styles.badge, checkedIn && { backgroundColor: colors.success + '1F' }]}>
                <Ionicons
                  name={checkedIn ? 'checkmark-circle' : 'ticket-outline'}
                  size={15}
                  color={checkedIn ? colors.success : colors.primary}
                />
                <Text style={[styles.badgeText, checkedIn && { color: colors.success }]}>
                  {checkedIn ? 'Checked in' : paidAmount > 0 ? 'Paid ticket' : 'Free ticket'}
                </Text>
              </View>
            </View>

            <View style={styles.qrWrap}>
              {matrix ? (
                <TicketQr matrix={matrix} />
              ) : (
                <Text style={styles.qrError}>
                  The ticket text is too long to show as a QR code. Give the ticket code below to the organizer.
                </Text>
              )}
              {ticket.ticketCode ? (
                <Text style={styles.codeText}>
                  Ticket code: <Text style={styles.codeValue}>{ticket.ticketCode}</Text>
                </Text>
              ) : null}
            </View>

            <View style={styles.divider} />
            <View style={styles.row}>
              <Text style={styles.rowLabel}>Ticket</Text>
              <Text style={styles.rowValue}>
                {paidAmount > 0 ? `Paid · ${formatPrice(paidAmount)}` : 'Free reservation'}
              </Text>
            </View>
            {ticket.payment?.reference ? (
              <View style={styles.row}>
                <Text style={styles.rowLabel}>Payment reference</Text>
                <Text style={styles.rowValueSmall} numberOfLines={1}>{ticket.payment.reference}</Text>
              </View>
            ) : null}
            {checkedIn && checkedInDate ? (
              <View style={styles.row}>
                <Text style={styles.rowLabel}>Checked in</Text>
                <Text style={[styles.rowValue, { color: colors.success }]}>{timeAgo(checkedInDate)}</Text>
              </View>
            ) : null}

            <Text style={styles.offlineNote}>
              This ticket is saved on this device. You can open it without internet at the door.
            </Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function TicketQr({ matrix }) {
  const quiet = 4;
  const total = matrix.length + quiet * 2;
  const cell = Math.max(3, Math.floor(232 / total));
  const rows = [];
  for (let y = 0; y < total; y += 1) {
    const row = [];
    for (let x = 0; x < total; x += 1) {
      const mx = x - quiet;
      const my = y - quiet;
      const dark =
        mx >= 0 && my >= 0 && mx < matrix.length && my < matrix.length && matrix[my][mx] === 1;
      row.push(
        <View
          key={x}
          style={{ width: cell, height: cell, backgroundColor: dark ? '#111111' : '#ffffff' }}
        />
      );
    }
    rows.push(
      <View key={y} style={{ flexDirection: 'row' }}>
        {row}
      </View>
    );
  }
  return (
    <View style={{ backgroundColor: '#fff', padding: 10, borderRadius: 16, borderWidth: 2, borderColor: '#111' }}>
      {rows}
    </View>
  );
}

const createStyles = (colors) =>
  StyleSheet.create({
    topBar: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingTop: 6,
      paddingBottom: 4,
    },
    pageTitle: { fontSize: 20, fontWeight: '800', color: colors.text, marginLeft: 10 },
    hint: { fontSize: 13, color: colors.muted, marginBottom: 12 },
    card: {
      backgroundColor: colors.card,
      borderRadius: radius.lg,
      overflow: 'hidden',
      borderWidth: 1,
      borderColor: colors.border,
      ...shadow,
    },
    hero: { backgroundColor: colors.primary, padding: 18 },
    heroLabel: { fontSize: 10, fontWeight: '800', color: 'rgba(255,255,255,0.75)', letterSpacing: 0.8 },
    heroTitle: { fontSize: 20, fontWeight: '800', color: '#fff', marginTop: 4, lineHeight: 26 },
    heroRow: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
    heroText: { color: '#fff', fontSize: 13, marginLeft: 7, flexShrink: 1 },
    attendeeRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
    label: { fontSize: 10, fontWeight: '800', color: colors.muted, letterSpacing: 0.6 },
    attendeeName: { fontSize: 15, fontWeight: '800', color: colors.text, marginTop: 2 },
    attendeeMeta: { fontSize: 12, color: colors.muted, marginTop: 1 },
    badge: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.soft,
      borderRadius: radius.pill,
      paddingHorizontal: 10,
      paddingVertical: 6,
      marginLeft: 8,
    },
    badgeText: { fontSize: 11, fontWeight: '800', color: colors.primary, marginLeft: 4 },
    qrWrap: { alignItems: 'center' },
    qrError: { fontSize: 13, color: colors.muted, textAlign: 'center', lineHeight: 19 },
    codeText: { fontSize: 13, color: colors.muted, marginTop: 10 },
    codeValue: { fontWeight: '800', color: colors.text, letterSpacing: 1.2 },
    divider: { height: 1, backgroundColor: colors.border, marginVertical: 16 },
    row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
    rowLabel: { fontSize: 13, color: colors.muted },
    rowValue: { fontSize: 13, fontWeight: '700', color: colors.text },
    rowValueSmall: { fontSize: 11, color: colors.text, flexShrink: 1, marginLeft: 12 },
    offlineNote: { fontSize: 11, color: colors.muted, textAlign: 'center', marginTop: 8, lineHeight: 16 },
  });
