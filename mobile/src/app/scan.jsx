import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { Text } from '../components/Type';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Screen, Button, Field, Avatar, Notice, Loading, EmptyState } from '../components/ui';
import { useColors } from '../context/ThemeContext';
import { radius, shadow } from '../theme';
import {
  subscribeEvents, subscribeOrganizerRegistrations, getRegistration, checkInRegistration,
  undoCheckInRegistration,
} from '../lib/api';
import { parseTicketPayload } from '../lib/ticketPass';
import { formatPrice, timeAgo } from '../lib/format';
import { useAuth } from '../context/AuthContext';

export default function ScanScreen() {
  const router = useRouter();
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { user, profile } = useAuth();
  const [permission, requestPermission] = useCameraPermissions();
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [registrations, setRegistrations] = useState([]);
  const [manual, setManual] = useState('');
  const [working, setWorking] = useState(false);
  const [result, setResult] = useState(null);

  const scannedRef = useRef('');
  const workingRef = useRef(false);

  const organizer = profile?.role === 'organizer' || profile?.role === 'admin';

  useEffect(() => {
    if (!user) return undefined;
    return subscribeEvents(
      (list) => {
        setEvents(list);
        setLoading(false);
      },
      undefined,
      user.uid
    );
  }, [user]);

  const hosted = useMemo(
    () =>
      events
        .filter((e) => e.createdBy && e.createdBy === user?.uid)
        .sort((a, b) => new Date(b.dateISO) - new Date(a.dateISO)),
    [events, user]
  );
  const eventIds = useMemo(() => hosted.map((e) => e.id), [hosted]);

  useEffect(
    () => subscribeOrganizerRegistrations(eventIds, setRegistrations),
    [eventIds.join(',')] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const stats = useMemo(() => {
    const out = { total: 0, checkedIn: 0, byEvent: {} };
    hosted.forEach((e) => {
      out.byEvent[e.id] = { title: e.title, total: 0, checkedIn: 0 };
    });
    registrations.forEach((r) => {
      out.total += 1;
      if (!out.byEvent[r.eventId]) out.byEvent[r.eventId] = { title: r.eventTitle || '', total: 0, checkedIn: 0 };
      out.byEvent[r.eventId].total += 1;
      if (r.checkedInAt) {
        out.checkedIn += 1;
        out.byEvent[r.eventId].checkedIn += 1;
      }
    });
    return out;
  }, [hosted, registrations]);

  const recent = useMemo(
    () =>
      registrations
        .filter((r) => r.checkedInAt)
        .sort((a, b) => b.checkedInAt.getTime() - a.checkedInAt.getTime())
        .slice(0, 10),
    [registrations]
  );

  useEffect(
    () => () => {
      setCameraActive(false);
    },
    []
  );

  const handleDecode = useCallback(
    async (raw) => {
      const ticket = parseTicketPayload(raw);
      if (!ticket) {
        setResult({ tone: 'error', title: 'Not a valid ticket', message: 'This QR code is not an EventPadi ticket.' });
        return;
      }
      const event = hosted.find((e) => e.id === ticket.eventId);
      if (!event) {
        setResult({ tone: 'error', title: 'Wrong event', message: 'This ticket is for an event you do not host.' });
        return;
      }
      workingRef.current = true;
      setWorking(true);
      try {
        const reg = await getRegistration(ticket.eventId, ticket.uid);
        if (!reg || reg.eventId !== ticket.eventId || reg.uid !== ticket.uid) {
          setResult({ tone: 'error', title: 'Ticket not found', message: `No registration found for ${event.title}.` });
          return;
        }
        if (String(reg.ticketCode || '') !== ticket.ticketCode) {
          setResult({
            tone: 'error',
            title: 'Ticket code is not valid',
            message: 'This code does not match the registration. Do not let this person in.',
            name: reg.userName || 'EventPadi user',
            photo: reg.userPhoto || '',
          });
          return;
        }
        const base = {
          name: reg.userName || 'EventPadi user',
          photo: reg.userPhoto || '',
          email: reg.userEmail || '',
          eventTitle: event.title || '',
        };
        if (reg.checkedInAt) {
          setResult({
            tone: 'info',
            title: 'Already checked in',
            message: `Checked in ${timeAgo(reg.checkedInAt)}. Do not let this person in again.`,
            eventId: ticket.eventId,
            uid: ticket.uid,
            canUndo: true,
            ...base,
          });
          return;
        }
        await checkInRegistration(ticket.eventId, ticket.uid, user.uid);
        setResult({
          tone: 'success',
          title: 'Checked in',
          message: reg.payment ? `Paid ticket · ${formatPrice(reg.payment.amount)}` : 'Free reservation',
          eventId: ticket.eventId,
          uid: ticket.uid,
          canUndo: true,
          ...base,
        });
      } catch (err) {
        setResult({
          tone: 'error',
          title: 'Could not check in',
          message:
            err?.code === 'permission-denied'
              ? 'You can only check in tickets for your own events.'
              : 'Check your connection and try again.',
        });
      } finally {
        workingRef.current = false;
        setWorking(false);
      }
    },
    [hosted, user]
  );

  // Reverse a wrong check-in. The guest can then be scanned again.
  const undoCheckIn = async (eventId, uid, name = '') => {
    if (workingRef.current || !eventId || !uid) return;
    workingRef.current = true;
    setWorking(true);
    try {
      await undoCheckInRegistration(eventId, uid);
      setResult({
        tone: 'info',
        title: 'Check-in undone',
        message: `${name || 'This guest'} is no longer checked in. You can scan the ticket again.`,
      });
    } catch (err) {
      setResult({
        tone: 'error',
        title: 'Could not undo check-in',
        message:
          err?.code === 'permission-denied'
            ? 'You can only change check-ins for your own events.'
            : 'Check your connection and try again.',
      });
    } finally {
      workingRef.current = false;
      setWorking(false);
    }
  };

  const startCamera = async () => {
    setCameraError('');
    if (!permission?.granted) {
      const next = await requestPermission();
      if (!next?.granted) {
        setCameraError('Camera access is needed to scan tickets. Allow the camera or type the ticket text below.');
        return;
      }
    }
    scannedRef.current = '';
    setResult(null);
    setCameraActive(true);
  };

  const onBarcodeScanned = ({ data }) => {
    if (!data || workingRef.current || scannedRef.current === data) return;
    scannedRef.current = data;
    handleDecode(data);
  };

  const scanNext = () => {
    scannedRef.current = '';
    setResult(null);
    setManual('');
  };

  const submitManual = () => {
    if (!manual.trim() || workingRef.current) return;
    scannedRef.current = manual.trim();
    handleDecode(manual.trim());
  };

  const toneColor = { success: colors.success, info: '#F59E0B', error: colors.danger };

  if (loading) return <Loading label="Loading check-in..." />;

  if (!organizer) {
    return (
      <Screen>
        <View style={styles.headerRow}>
          <TouchableOpacity onPress={() => router.back()} hitSlop={10}>
            <Ionicons name="arrow-back" size={22} color={colors.text} />
          </TouchableOpacity>
          <Text style={styles.pageTitle}>Ticket check-in</Text>
        </View>
        <EmptyState
          icon="shield-outline"
          title="This screen is for organizers"
          message="Only the organizer of an event can check in its tickets."
          action={<Button title="Back to profile" small style={{ marginTop: 14 }} onPress={() => router.replace('/profile')} />}
        />
      </Screen>
    );
  }

  return (
    <Screen>
      <View style={styles.headerRow}>
        <TouchableOpacity onPress={() => router.back()} hitSlop={10}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.pageTitle}>Ticket check-in</Text>
      </View>
      <Text style={styles.subtitle}>Scan a ticket QR code at the door, or type the ticket text.</Text>

      {hosted.length === 0 ? (
        <Notice type="error" message="You have not created an event yet. Check-in works for tickets of your own events." />
      ) : null}

      <View style={styles.cameraBox}>
        {cameraActive ? (
          <>
            <CameraView
              style={StyleSheet.absoluteFill}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={onBarcodeScanned}
            />
            <View pointerEvents="none" style={styles.scanFrame} />
          </>
        ) : (
          <View style={styles.cameraPlaceholder}>
            <Ionicons name="qr-code-outline" size={44} color="#fff" />
            <Text style={styles.cameraPlaceholderText}>Start the camera and point it at the ticket QR code.</Text>
          </View>
        )}
      </View>

      {cameraError ? <Text style={styles.cameraError}>{cameraError}</Text> : null}

      <View style={styles.buttonRow}>
        {cameraActive ? (
          <Button title="Stop camera" variant="outline" icon="camera-reverse-outline" onPress={() => setCameraActive(false)} style={{ marginRight: 8 }} />
        ) : (
          <Button title="Start camera" icon="camera-outline" onPress={startCamera} style={{ marginRight: 8 }} />
        )}
        <Button title="Scan next" variant="outline" icon="refresh-outline" onPress={scanNext} />
      </View>

      {result ? (
        <View style={[styles.resultCard, { borderColor: toneColor[result.tone] || colors.danger }]}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
            <Ionicons
              name={result.tone === 'error' ? 'close-circle' : 'checkmark-circle'}
              size={24}
              color={toneColor[result.tone] || colors.danger}
            />
            <View style={{ flex: 1, marginLeft: 10 }}>
              <Text style={[styles.resultTitle, { color: toneColor[result.tone] || colors.danger }]}>{result.title}</Text>
              <Text style={styles.resultMessage}>{result.message}</Text>
              {result.name ? (
                <View style={styles.resultPerson}>
                  <Avatar name={result.name} uri={result.photo} size={30} />
                  <View style={{ flex: 1, marginLeft: 8 }}>
                    <Text style={styles.resultName} numberOfLines={1}>{result.name}</Text>
                    <Text style={styles.resultMeta} numberOfLines={1}>
                      {result.eventTitle}
                      {result.email ? ` · ${result.email}` : ''}
                    </Text>
                  </View>
                </View>
              ) : null}
              {result.canUndo && result.eventId && result.uid ? (
                <TouchableOpacity
                  onPress={() => undoCheckIn(result.eventId, result.uid, result.name)}
                  disabled={working}
                  activeOpacity={0.8}
                  style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', marginTop: 10, borderWidth: 1, borderColor: colors.primary, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 6 }}
                >
                  <Ionicons name="arrow-undo-outline" size={14} color={colors.primary} />
                  <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 12, marginLeft: 5 }}>
                    {working ? 'Undoing...' : 'Undo check-in'}
                  </Text>
                </TouchableOpacity>
              ) : null}
            </View>
          </View>
        </View>
      ) : null}

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Type the ticket text</Text>
        <Text style={styles.cardHint}>
          The ticket text starts with ep1| and sits under the QR code in the ticket.
        </Text>
        <Field
          placeholder="ep1|eventId|uid|code"
          value={manual}
          onChangeText={setManual}
          autoCapitalize="none"
          autoCorrect={false}
          multiline
        />
        <Button
          title={working ? 'Checking...' : 'Check in ticket'}
          small
          loading={working}
          disabled={!manual.trim()}
          onPress={submitManual}
          style={{ alignSelf: 'flex-start', marginTop: 10 }}
        />
      </View>

      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <Text style={styles.statValue}>{stats.total}</Text>
          <Text style={styles.statLabel}>Registrations</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={[styles.statValue, { color: colors.success }]}>{stats.checkedIn}</Text>
          <Text style={styles.statLabel}>Checked in</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={[styles.statValue, { color: colors.primary }]}>{Math.max(stats.total - stats.checkedIn, 0)}</Text>
          <Text style={styles.statLabel}>Still to arrive</Text>
        </View>
      </View>

      {hosted.length > 1 ? (
        <View style={styles.card}>
          <Text style={styles.listTitle}>BY EVENT</Text>
          {hosted.map((e) => {
            const s = stats.byEvent[e.id] || { total: 0, checkedIn: 0 };
            return (
              <View key={e.id} style={styles.eventRow}>
                <Text style={styles.eventName} numberOfLines={1}>{e.title}</Text>
                <Text style={styles.eventCount}>{s.checkedIn} of {s.total} checked in</Text>
              </View>
            );
          })}
        </View>
      ) : null}

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Recent check-ins</Text>
        {recent.length === 0 ? (
          <Text style={styles.cardHint}>No one has checked in yet.</Text>
        ) : (
          recent.map((r, i) => (
            <View key={r.id} style={[styles.recentRow, i > 0 && { borderTopWidth: 1, borderTopColor: colors.border }]}>
              <Avatar name={r.userName || 'U'} uri={r.userPhoto} size={30} />
              <View style={{ flex: 1, marginLeft: 8 }}>
                <Text style={styles.recentName} numberOfLines={1}>{r.userName || 'EventPadi user'}</Text>
                <Text style={styles.recentMeta} numberOfLines={1}>
                  {r.eventTitle}
                  {r.payment ? ` · Paid ${formatPrice(r.payment.amount)}` : ''}
                </Text>
              </View>
              <Text style={styles.recentTime}>{r.checkedInAt ? timeAgo(r.checkedInAt) : ''}</Text>
              <TouchableOpacity
                onPress={() => undoCheckIn(r.eventId, r.uid, r.userName)}
                disabled={working}
                activeOpacity={0.8}
                style={{ marginLeft: 8, borderWidth: 1, borderColor: colors.primary, borderRadius: radius.sm, paddingHorizontal: 8, paddingVertical: 4 }}
              >
                <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 10 }}>Undo</Text>
              </TouchableOpacity>
            </View>
          ))
        )}
      </View>
      <View style={{ height: 20 }} />
    </Screen>
  );
}

const createStyles = (colors) =>
  StyleSheet.create({
    headerRow: { flexDirection: 'row', alignItems: 'center', marginTop: 6, marginBottom: 6 },
    pageTitle: { fontSize: 20, fontWeight: '800', color: colors.text, marginLeft: 10 },
    subtitle: { fontSize: 13, color: colors.muted, marginBottom: 14, lineHeight: 19 },
    cameraBox: {
      height: 250,
      borderRadius: radius.lg,
      overflow: 'hidden',
      backgroundColor: '#0f0b24',
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 10,
    },
    cameraPlaceholder: { alignItems: 'center', paddingHorizontal: 24 },
    cameraPlaceholderText: { color: 'rgba(255,255,255,0.85)', fontSize: 13, textAlign: 'center', marginTop: 10, lineHeight: 19 },
    scanFrame: {
      position: 'absolute',
      width: 180,
      height: 180,
      borderRadius: 22,
      borderWidth: 3,
      borderColor: 'rgba(255,255,255,0.9)',
    },
    cameraError: { color: colors.danger, fontSize: 12, marginBottom: 8, lineHeight: 17 },
    buttonRow: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 12 },
    resultCard: {
      backgroundColor: colors.card,
      borderRadius: radius.lg,
      padding: 14,
      marginBottom: 12,
      borderWidth: 1.5,
    },
    resultTitle: { fontSize: 16, fontWeight: '800' },
    resultMessage: { fontSize: 13, color: colors.text, marginTop: 2, lineHeight: 18 },
    resultPerson: { flexDirection: 'row', alignItems: 'center', marginTop: 10 },
    resultName: { fontSize: 14, fontWeight: '700', color: colors.text },
    resultMeta: { fontSize: 11, color: colors.muted, marginTop: 1 },
    card: {
      backgroundColor: colors.card,
      borderRadius: radius.lg,
      padding: 14,
      marginBottom: 12,
      borderWidth: 1,
      borderColor: colors.border,
      ...shadow,
    },
    cardTitle: { fontSize: 15, fontWeight: '800', color: colors.text, marginBottom: 4 },
    cardHint: { fontSize: 12, color: colors.muted, lineHeight: 17, marginBottom: 8 },
    statsRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 },
    statCard: {
      width: '32%',
      backgroundColor: colors.card,
      borderRadius: radius.md,
      padding: 12,
      borderWidth: 1,
      borderColor: colors.border,
      ...shadow,
    },
    statValue: { fontSize: 20, fontWeight: '800', color: colors.text },
    statLabel: { fontSize: 11, color: colors.muted, marginTop: 2 },
    listTitle: { fontSize: 11, fontWeight: '700', color: colors.muted, letterSpacing: 0.5, marginBottom: 6 },
    eventRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 6 },
    eventName: { fontSize: 13, fontWeight: '700', color: colors.text, flex: 1, marginRight: 8 },
    eventCount: { fontSize: 12, color: colors.muted },
    recentRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 7 },
    recentName: { fontSize: 13, fontWeight: '700', color: colors.text },
    recentMeta: { fontSize: 11, color: colors.muted },
    recentTime: { fontSize: 11, color: colors.muted, marginLeft: 8 },
  });
