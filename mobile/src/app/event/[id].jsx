import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Share,
  Pressable,
  KeyboardAvoidingView,
  Platform,
  Image,
  Linking,
} from 'react-native';
import { Text } from '../../components/Type';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useVideoPlayer, VideoView } from 'expo-video';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Avatar, Notice, EmptyState, Loading, Field, SectionHeader } from '../../components/ui';
import EventCard from '../../components/EventCard';
import MediaCarousel from '../../components/MediaCarousel';
import { coverFor, eventWhenLabel } from '../../lib/catalog';
import { radius, shadow, CATEGORY_COLORS } from '../../theme';
import { useColors } from '../../context/ThemeContext';
import {
  subscribeEvents,
  subscribeDiscussions,
  postDiscussion,
  toggleListField,
  eventLocation,
  registerForEvent,
  cancelRegistration,
  subscribeAttendees,
  requestConversation,
  EVENT_STATUS_LABEL,
} from '../../lib/api';
import { formatDateLong, formatPrice, timeAgo, googleCalendarUrl, mapsUrl } from '../../lib/format';
import { startTicketCheckout, verifyTicketPayment } from '../../lib/tickets';
import { enableReminders, syncEventReminders } from '../../lib/remindersNative';
import { useAuth } from '../../context/AuthContext';

export default function EventDetailsScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { user, profile, displayName } = useAuth();
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [discussions, setDiscussions] = useState([]);
  const [attendees, setAttendees] = useState([]);
  const [question, setQuestion] = useState('');
  const [posting, setPosting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [pendingReference, setPendingReference] = useState('');
  const [notice, setNotice] = useState({ type: 'error', message: '' });
  const [calendarOffer, setCalendarOffer] = useState(false);
  const [reminding, setReminding] = useState(false);

  useEffect(
    () =>
      subscribeEvents(
        (list) => {
          setEvents(list);
          setLoading(false);
        },
        undefined,
        user?.uid
      ),
    [user?.uid]
  );

  useEffect(() => {
    if (!id || !user) {
      setDiscussions([]);
      return undefined;
    }
    return subscribeDiscussions(id, setDiscussions);
  }, [id, user]);

  useEffect(() => {
    if (!id || !user) {
      setAttendees([]);
      return undefined;
    }
    return subscribeAttendees(id, setAttendees);
  }, [id, user]);

  const event = useMemo(() => events.find((e) => e.id === id), [events, id]);
  const related = useMemo(
    () => events.filter((e) => e.id !== id && e.status === 'published' && e.category === event?.category).slice(0, 4),
    [events, id, event]
  );

  const going = profile?.rsvpEventIds || [];
  const favorites = profile?.favoriteEventIds || [];
  const isGoing = going.includes(event?.id);
  const isFavorite = favorites.includes(event?.id);
  // Paid events use the Paystack checkout. Built-in sample events stay free.
  const isPaidEvent = event?.source === 'custom' && Number(event?.price) > 0;
  const isOwner = event?.createdBy && event.createdBy === user?.uid;
  const isPending = event?.status === 'pending';
  const isRejected = event?.status === 'rejected';
  const canSeeAttendees = isGoing || isOwner;

  if (loading) return <Loading label="Loading event..." />;

  if (!event) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
        <View style={{ padding: 18 }}>
          <TouchableOpacity onPress={() => router.back()} hitSlop={10}>
            <Ionicons name="arrow-back" size={24} color={colors.text} />
          </TouchableOpacity>
        </View>
        <EmptyState
          icon="calendar-outline"
          title="Event not found"
          message="This event may have been removed, or it is still waiting for review."
          action={<Button title="Back to events" small style={{ marginTop: 14 }} onPress={() => router.replace('/discover')} />}
        />
      </SafeAreaView>
    );
  }

  const color = CATEGORY_COLORS[event.category] || colors.primary;

  // This page is public. Guests must sign in before they reserve, save or chat.
  const requireLogin = () => router.push({ pathname: '/login', params: { redirect: `/event/${id}` } });

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  const toggleGoing = async () => {
    setNotice({ type: 'error', message: '' });
    if (!user) return requireLogin();
    if (isPending || isRejected) {
      return setNotice({ type: 'error', message: 'This event is not published yet, so reservations are not open.' });
    }
    setBusy(true);
    try {
      if (isGoing) {
        await cancelRegistration(event, user.uid);
        setCalendarOffer(false);
        setNotice({ type: 'success', message: 'Reservation cancelled.' });
      } else {
        await registerForEvent(event, user, displayName || user.email, profile?.photoURL || '');
        setCalendarOffer(true);
        setNotice({ type: 'success', message: "You're going! See who else is going in the Attendees section." });
      }
    } catch (e) {
      setNotice({ type: 'error', message: 'Could not save your reservation. Please try again.' });
    } finally {
      setBusy(false);
    }
  };

  // Start the Paystack checkout page for a paid ticket in the phone browser.
  // When the buyer returns, the Check payment button confirms the payment.
  const buyTicket = async () => {
    setNotice({ type: 'error', message: '' });
    if (!user) return requireLogin();
    if (isPending || isRejected) {
      return setNotice({ type: 'error', message: 'This event is not published yet, so ticket sales are not open.' });
    }
    setBusy(true);
    try {
      const token = await user.getIdToken();
      const result = await startTicketCheckout(token, event.id);
      setPendingReference(result.reference || '');
      try {
        await Linking.openURL(result.authorizationUrl);
        setNotice({ type: 'success', message: 'Finish the payment in your browser, then come back and tap "Check payment".' });
      } catch {
        setPendingReference('');
        setNotice({ type: 'error', message: 'Could not open the payment page on this device.' });
      }
    } catch (e) {
      setNotice({ type: 'error', message: e?.message || 'Could not start checkout. Please try again.' });
    } finally {
      setBusy(false);
    }
  };

  // Ask the server to check the pending payment. The server saves the ticket,
  // then we add the event to the buyer's list so the app shows it.
  const checkPendingPayment = async () => {
    if (!pendingReference || !user || checking) return;
    setChecking(true);
    setNotice({ type: 'success', message: 'Checking your payment...' });
    try {
      const token = await user.getIdToken();
      const result = await verifyTicketPayment(token, pendingReference);
      if (!result.ok || !result.payment) {
        setNotice({ type: 'error', message: result.error || 'We have not seen your payment yet. Finish the payment, then check again.' });
        return;
      }
      const alreadyGoing = (profile?.rsvpEventIds || []).includes(event.id);
      if (!alreadyGoing) {
        try {
          await toggleListField(user.uid, 'rsvpEventIds', event.id, true);
        } catch {
          // The ticket is saved on the server. The list updates on the next sign-in.
        }
      }
      setPendingReference('');
      setCalendarOffer(true);
      setNotice({ type: 'success', message: "Payment received. You're going! Your ticket is saved." });
    } catch (e) {
      setNotice({ type: 'error', message: e?.message || 'Could not check your payment. Try again in a moment.' });
    } finally {
      setChecking(false);
    }
  };

  const toggleFavorite = async () => {
    if (!user) return requireLogin();
    try {
      await toggleListField(user.uid, 'favoriteEventIds', event.id, !isFavorite);
    } catch (e) {
      setNotice({ type: 'error', message: 'Could not update saved events.' });
    }
  };

  const messageAttendee = async (attendee) => {
    setNotice({ type: 'error', message: '' });
    if (!user) return requireLogin();
    try {
      const cid = await requestConversation(event, user.uid, attendee.uid, displayName || user.email);
      router.push(`/chat/${cid}`);
    } catch (e) {
      setNotice({ type: 'error', message: 'Could not open a chat request. Make sure you are going to this event, then try again.' });
    }
  };

  const shareEvent = async () => {
    try {
      await Share.share({
        message: `${event.title} — ${formatDateLong(event.dateISO)} at ${eventLocation(event)}. Found on EventPadi.`,
      });
    } catch (e) {}
  };

  const submitQuestion = async () => {
    if (!user) return requireLogin();
    if (!question.trim()) return;
    setPosting(true);
    try {
      await postDiscussion(
        event.id,
        { uid: user.uid, displayName, photoURL: profile?.photoURL || '' },
        question.trim(),
        profile?.photoURL || ''
      );
      setQuestion('');
    } catch (e) {
      setNotice({ type: 'error', message: 'Could not post your question. Please try again.' });
    } finally {
      setPosting(false);
    }
  };

  const attendeesCount = attendees.length;
  const mediaSlides = (event.media || []).filter((m) => m && (m.url || m.uri));
  const photos = mediaSlides.filter((m) => m.type !== 'video');
  const videos = mediaSlides.filter((m) => m.type === 'video');
  const heroSlides = mediaSlides.length
    ? mediaSlides
    : [{ type: 'image', url: event.coverImage || coverFor(event.category) }];
  const locationText = eventLocation(event);
  const whenLabel = eventWhenLabel(event.dateISO);
  const calendarLink = googleCalendarUrl(event, locationText);
  const directionsLink = mapsUrl(event, locationText);

  const openLink = async (url) => {
    if (!url) return;
    try {
      await Linking.openURL(url);
    } catch (e) {
      setNotice({ type: 'error', message: 'Could not open the link on this device.' });
    }
  };

  // Turn on phone reminders and schedule them for this event right away.
  const remindMe = async () => {
    if (reminding) return;
    setReminding(true);
    try {
      const result = await enableReminders();
      if (!result.ok) {
        setNotice({ type: 'error', message: result.message });
        return;
      }
      const goingIds = Array.from(new Set([...(profile?.rsvpEventIds || []), event.id]));
      await syncEventReminders(events, { ...profile, rsvpEventIds: goingIds });
      setNotice({
        type: 'success',
        message: 'Reminders are on. We will remind you 1 day and 1 hour before this event.',
      });
    } catch {
      setNotice({ type: 'error', message: 'Could not turn on reminders on this device.' });
    } finally {
      setReminding(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
          {/* Hero */}
          <View style={{ marginHorizontal: 14, marginTop: 6 }}>
            <MediaCarousel slides={heroSlides} height={240} showCaptions={false} showDots={false} />
            <View style={[styles.heroTop, styles.heroOverlay]} pointerEvents="box-none">
              <Pressable onPress={goBack} style={styles.circleBtn} hitSlop={8}>
                <Ionicons name="arrow-back" size={20} color="#18181B" />
              </Pressable>
              <View style={{ flexDirection: 'row' }}>
                <Pressable onPress={shareEvent} style={[styles.circleBtn, { marginRight: 10 }]} hitSlop={8}>
                  <Ionicons name="share-social-outline" size={19} color="#18181B" />
                </Pressable>
                <Pressable onPress={toggleFavorite} style={styles.circleBtn} hitSlop={8}>
                  <Ionicons
                    name={isFavorite ? 'heart' : 'heart-outline'}
                    size={19}
                    color={isFavorite ? colors.accent : '#18181B'}
                  />
                </Pressable>
              </View>
            </View>
          </View>

          <View style={{ padding: 18 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 10 }}>
              <View style={[styles.heroTag, { alignSelf: 'flex-start', backgroundColor: color + '1F', marginBottom: 0 }]}>
                <Text style={{ color, fontWeight: '700', fontSize: 12 }}>{event.category}</Text>
              </View>
              {whenLabel ? (
                <View style={styles.whenTag}>
                  <Ionicons name="sparkles" size={11} color={colors.muted} />
                  <Text style={styles.whenText}>{whenLabel}</Text>
                </View>
              ) : null}
            </View>
            <Text style={styles.title}>{event.title}</Text>

            {isPending || isRejected ? (
              <Notice
                type={isPending ? 'success' : 'error'}
                message={
                  isPending
                    ? 'This event is waiting for review. Only you can see it right now. It becomes public once it is approved.'
                    : `This event was not approved.${event.reviewNote ? ` Reviewer note: ${event.reviewNote}` : ''}`
                }
              />
            ) : null}

            <View style={styles.metaCard}>
              <MetaRow colors={colors} icon="calendar-outline" text={formatDateLong(event.dateISO)} />
              {event.time ? <MetaRow colors={colors} icon="time-outline" text={event.time} /> : null}
              <MetaRow colors={colors} icon={event.isOnline ? 'videocam-outline' : 'location-outline'} text={eventLocation(event)} />
              {user ? (
                <MetaRow colors={colors} icon="people-outline" text={`${attendeesCount} ${attendeesCount === 1 ? 'person' : 'people'} going`} />
              ) : null}
              <MetaRow colors={colors} icon="pricetag-outline" text={formatPrice(event.price)} highlight />
            </View>

            <Notice type={notice.type} message={notice.message} onClose={() => setNotice({ type: 'error', message: '' })} />

            {/* Offered right after an RSVP or a paid ticket is confirmed. */}
            {calendarOffer && calendarLink ? (
              <View style={styles.calendarOffer}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Ionicons name="calendar-outline" size={20} color={colors.primary} />
                  <Text style={styles.calendarOfferTitle}>You're going! Add it to your calendar?</Text>
                </View>
                <Text style={styles.calendarOfferText}>
                  Save the date and get a reminder 1 day and 1 hour before it starts.
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 10 }}>
                  <Button
                    title="Google Calendar"
                    icon="calendar-outline"
                    small
                    onPress={() => openLink(calendarLink)}
                    style={{ marginRight: 8, marginBottom: 8 }}
                  />
                  <Button
                    title={reminding ? 'Turning on...' : 'Remind me'}
                    icon="alarm-outline"
                    small
                    variant="outline"
                    onPress={remindMe}
                    loading={reminding}
                    style={{ marginRight: 8, marginBottom: 8 }}
                  />
                  <Button
                    title="No thanks"
                    small
                    variant="outline"
                    onPress={() => setCalendarOffer(false)}
                    style={{ marginBottom: 8 }}
                  />
                </View>
              </View>
            ) : null}

            {pendingReference && !isGoing ? (
              <View style={styles.pendingBox}>
                <Text style={styles.pendingText}>
                  Paid in the browser? Tap below to confirm. Your ticket is saved as soon as the payment is confirmed.
                </Text>
                <Button
                  title={checking ? 'Checking payment...' : 'Check payment'}
                  icon="refresh-outline"
                  small
                  onPress={checkPendingPayment}
                  loading={checking}
                  style={{ alignSelf: 'flex-start', marginTop: 8 }}
                />
              </View>
            ) : null}

            {!isPending && !isRejected ? (
              isPaidEvent ? (
                isGoing ? (
                  <View style={styles.paidBadge}>
                    <Ionicons name="checkmark-circle" size={18} color={colors.primary} />
                    <Text style={{ color: colors.primary, fontWeight: '800', fontSize: 14, marginLeft: 6 }}>
                      You're going · Ticket paid
                    </Text>
                  </View>
                ) : (
                  <Button
                    title={`Buy ticket · ${formatPrice(event.price)}`}
                    icon="ticket-outline"
                    onPress={buyTicket}
                    loading={busy || checking}
                  />
                )
              ) : (
                <Button
                  title={isGoing ? "You're going · Tap to cancel" : 'Reserve your spot'}
                  icon={isGoing ? 'checkmark-circle' : 'ticket-outline'}
                  variant={isGoing ? 'outline' : 'primary'}
                  onPress={toggleGoing}
                  loading={busy}
                />
              )
            ) : (
              <Text style={styles.statusLine}>{EVENT_STATUS_LABEL[event.status] || event.status}</Text>
            )}
            {isGoing && !isPending && !isRejected ? (
              <Button
                title="View ticket"
                icon="qr-code-outline"
                variant="outline"
                onPress={() => router.push(`/ticket/${event.id}`)}
                style={{ marginTop: 10 }}
              />
            ) : null}
            {isPaidEvent && !isGoing ? (
              <Text style={styles.paidHint}>Secure checkout by Paystack. Your ticket is saved after the payment is confirmed.</Text>
            ) : null}
            {isOwner ? (
              <TouchableOpacity onPress={() => router.push('/organizer')} hitSlop={8} style={{ marginTop: 10 }}>
                <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 13 }}>Open organizer dashboard →</Text>
              </TouchableOpacity>
            ) : null}

            {calendarLink || directionsLink ? (
              <View style={styles.planCard}>
                <Text style={styles.planTitle}>Plan your visit</Text>
                {calendarLink ? (
                  <TouchableOpacity style={styles.planBtn} onPress={() => openLink(calendarLink)} activeOpacity={0.85}>
                    <Ionicons name="calendar-outline" size={17} color={colors.primary} />
                    <Text style={styles.planBtnText}>Add to Google Calendar</Text>
                    <Ionicons name="open-outline" size={15} color={colors.muted} />
                  </TouchableOpacity>
                ) : null}
                {directionsLink ? (
                  <TouchableOpacity style={styles.planBtn} onPress={() => openLink(directionsLink)} activeOpacity={0.85}>
                    <Ionicons name="navigate-outline" size={17} color={colors.primary} />
                    <Text style={styles.planBtnText}>Get directions</Text>
                    <Ionicons name="open-outline" size={15} color={colors.muted} />
                  </TouchableOpacity>
                ) : null}
              </View>
            ) : null}

            {/* Media */}
            {mediaSlides.length ? (
              <>
                <SectionHeader title="Photos & videos" />
                {photos.length ? (
                  <>
                    <Text style={styles.mediaLabel}>Photos</Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -18 }} contentContainerStyle={{ paddingHorizontal: 18 }}>
                      {photos.map((item, i) => (
                        <MediaItem key={`${item.url}-${i}`} item={item} colors={colors} styles={styles} />
                      ))}
                    </ScrollView>
                  </>
                ) : null}
                {videos.length ? (
                  <>
                    <Text style={styles.mediaLabel}>Videos</Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -18 }} contentContainerStyle={{ paddingHorizontal: 18 }}>
                      {videos.map((item, i) => (
                        <MediaItem key={`${item.url}-${i}`} item={item} colors={colors} styles={styles} />
                      ))}
                    </ScrollView>
                  </>
                ) : null}
              </>
            ) : null}

            <SectionHeader title="About this event" />
            <Text style={styles.body}>
              {event.description || 'The organizer has not added a description yet.'}
            </Text>

            {event.organizers?.length > 0 ? (
              <>
                <SectionHeader title="Organizers" />
                {event.organizers.map((org) => (
                  <View key={org.name} style={styles.personRow}>
                    <Avatar name={org.name} size={38} color={color} />
                    <View style={{ marginLeft: 10 }}>
                      <Text style={styles.personName}>{org.name}</Text>
                      <Text style={styles.personRole}>{org.role}</Text>
                    </View>
                  </View>
                ))}
              </>
            ) : null}

            {event.schedule?.length > 0 ? (
              <>
                <SectionHeader title="Schedule" />
                {event.schedule.map((item, index) => (
                  <View key={`${item.time}-${index}`} style={styles.scheduleRow}>
                    <View style={[styles.timePill, { backgroundColor: color + '18' }]}>
                      <Text style={{ color, fontWeight: '700', fontSize: 12 }}>{item.time}</Text>
                    </View>
                    <Text style={{ flex: 1, marginLeft: 12, color: colors.text, fontWeight: '600' }}>
                      {item.title}
                    </Text>
                  </View>
                ))}
              </>
            ) : null}

            {/* Attendees */}
            <SectionHeader title="Who is going" />
            <Text style={styles.attendeeHint}>
              Only people going to this event can message each other. Every chat needs the other person to accept your request first.
            </Text>
            {!canSeeAttendees ? (
              <Text style={styles.mutedText}>
                {user
                  ? 'Reserve your spot to see who is going and to message them.'
                  : 'Sign in and reserve your spot to see who is going and to message them.'}
              </Text>
            ) : attendees.length === 0 ? (
              <Text style={styles.mutedText}>No reservations yet. Be the first to reserve a spot.</Text>
            ) : (
              attendees.map((a) => (
                <View key={a.id} style={styles.attendeeRow}>
                  <Avatar name={a.userName || 'U'} uri={a.userPhoto} size={36} />
                  <View style={{ flex: 1, marginLeft: 10 }}>
                    <Text style={styles.personName} numberOfLines={1}>{a.userName || 'EventPadi user'}</Text>
                    <Text style={styles.personRole}>Going{a.createdAt ? ` · ${timeAgo(a.createdAt)}` : ''}</Text>
                  </View>
                  {user && a.uid !== user.uid ? (
                    isGoing ? (
                      <TouchableOpacity style={styles.msgBtn} onPress={() => messageAttendee(a)} activeOpacity={0.85}>
                        <Ionicons name="chatbubble-outline" size={14} color={colors.primary} />
                        <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 12, marginLeft: 4 }}>Message</Text>
                      </TouchableOpacity>
                    ) : null
                  ) : (
                    <Text style={styles.personRole}>You</Text>
                  )}
                </View>
              ))
            )}

            {/* Q&A */}
            <SectionHeader title="Questions & answers" />
            {user ? (
              <>
                <Field
                  placeholder="Ask the organizer or other attendees..."
                  value={question}
                  onChangeText={setQuestion}
                  multiline
                />
                <Button
                  title="Post question"
                  small
                  onPress={submitQuestion}
                  loading={posting}
                  disabled={!question.trim()}
                  style={{ alignSelf: 'flex-start', marginBottom: 14 }}
                />
              </>
            ) : (
              <>
                <Text style={styles.mutedText}>
                  Sign in to ask a question and to see what other people asked.
                </Text>
                <Button
                  title="Sign in to ask a question"
                  small
                  variant="outline"
                  onPress={requireLogin}
                  style={{ alignSelf: 'flex-start', marginBottom: 14 }}
                />
              </>
            )}
            {!user ? null : discussions.length === 0 ? (
              <Text style={styles.mutedText}>
                No questions yet. Be the first to ask something.
              </Text>
            ) : (
              discussions.map((d) => (
                <View key={d.id} style={styles.discussion}>
                  <Avatar name={d.authorName || 'U'} uri={d.authorPhoto} size={34} />
                  <View style={{ flex: 1, marginLeft: 10 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <Text style={styles.personName}>{d.authorName}</Text>
                      <Text style={{ color: colors.muted, fontSize: 11, marginLeft: 8 }}>
                        {timeAgo(d.createdAt)}
                      </Text>
                    </View>
                    <Text style={{ color: colors.text, marginTop: 3, lineHeight: 20 }}>{d.text}</Text>
                  </View>
                </View>
              ))
            )}

            {related.length > 0 ? (
              <>
                <SectionHeader title="Similar events" />
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={{ marginHorizontal: -18 }}
                  contentContainerStyle={{ paddingHorizontal: 18 }}
                >
                  {related.map((item) => (
                    <EventCard
                      key={item.id}
                      event={item}
                      compact
                      isFavorite={favorites.includes(item.id)}
                      onPress={() => router.push(`/event/${item.id}`)}
                    />
                  ))}
                </ScrollView>
              </>
            ) : null}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function MediaItem({ item, colors, styles }) {
  const isVideo = item.type === 'video';
  const player = useVideoPlayer(isVideo ? item.url : null, (p) => {
    if (isVideo) p.muted = true;
  });
  return (
    <View style={[styles.mediaBox, { backgroundColor: isVideo ? '#000' : '#0f0b24' }]}>
      {isVideo ? (
        <VideoView player={player} style={{ width: '100%', height: '100%' }} nativeControls contentFit="contain" />
      ) : (
        <Image source={{ uri: item.url }} style={{ width: '100%', height: '100%' }} resizeMode="contain" />
      )}
    </View>
  );
}

function MetaRow({ icon, text, highlight, colors }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 10 }}>
      <Ionicons name={icon} size={17} color={colors.primary} />
      <Text
        style={{
          marginLeft: 10,
          fontSize: 14,
          color: highlight ? colors.primary : colors.text,
          fontWeight: highlight ? '800' : '500',
        }}
      >
        {text}
      </Text>
    </View>
  );
}

const createStyles = (colors) =>
  StyleSheet.create({
    heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    heroOverlay: { position: 'absolute', top: 12, left: 12, right: 12 },
    circleBtn: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: '#fff',
      alignItems: 'center',
      justifyContent: 'center',
    },
    heroTag: {
      alignSelf: 'center',
      backgroundColor: 'rgba(17, 12, 46, 0.35)',
      paddingHorizontal: 12,
      paddingVertical: 5,
      borderRadius: radius.pill,
    },
    title: { fontSize: 24, fontWeight: '800', color: colors.text, lineHeight: 31, marginBottom: 14 },
    metaCard: {
      backgroundColor: colors.card,
      borderRadius: radius.lg,
      padding: 16,
      marginBottom: 14,
      ...shadow,
    },
    statusLine: { color: colors.muted, fontSize: 13, fontWeight: '600', marginTop: 4 },
    pendingBox: {
      backgroundColor: colors.soft,
      borderRadius: radius.md,
      padding: 12,
      marginBottom: 12,
    },
    pendingText: { color: colors.text, fontSize: 12, lineHeight: 17 },
    calendarOffer: {
      backgroundColor: colors.card,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.primary,
      padding: 14,
      marginBottom: 14,
      ...shadow,
    },
    calendarOfferTitle: { fontSize: 14, fontWeight: '800', color: colors.text, marginLeft: 8, flex: 1 },
    calendarOfferText: { fontSize: 12, color: colors.muted, marginTop: 6, lineHeight: 17 },
    paidBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.soft,
      borderRadius: radius.md,
      paddingVertical: 13,
      paddingHorizontal: 14,
    },
    paidHint: { color: colors.muted, fontSize: 12, lineHeight: 17, textAlign: 'center', marginTop: 8 },
    whenTag: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.soft,
      borderRadius: radius.pill,
      paddingHorizontal: 10,
      paddingVertical: 5,
      marginLeft: 8,
    },
    whenText: { color: colors.muted, fontWeight: '700', fontSize: 12, marginLeft: 4 },
    planCard: {
      backgroundColor: colors.card,
      borderRadius: radius.lg,
      padding: 14,
      marginTop: 14,
      ...shadow,
    },
    planTitle: { fontSize: 14, fontWeight: '800', color: colors.text, marginBottom: 4 },
    planBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.soft,
      borderRadius: radius.md,
      paddingHorizontal: 12,
      paddingVertical: 11,
      marginTop: 8,
    },
    planBtnText: { flex: 1, marginLeft: 8, fontSize: 13, fontWeight: '700', color: colors.text },
    mediaBox: {
      width: 270,
      height: 170,
      borderRadius: radius.md,
      overflow: 'hidden',
      backgroundColor: '#0f0b24',
      padding: 6,
      marginRight: 12,
    },
    mediaLabel: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.muted,
      textTransform: 'uppercase',
      marginBottom: 8,
      marginTop: -4,
    },
    body: { fontSize: 14, color: colors.text, lineHeight: 22 },
    personRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
    personName: { fontSize: 14, fontWeight: '700', color: colors.text },
    personRole: { fontSize: 12, color: colors.muted, marginTop: 1 },
    scheduleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.card,
      borderRadius: radius.md,
      padding: 12,
      marginBottom: 8,
    },
    timePill: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.sm },
    attendeeHint: { fontSize: 12, color: colors.muted, lineHeight: 17, marginBottom: 10 },
    mutedText: { color: colors.muted, fontSize: 13, lineHeight: 19, marginBottom: 8 },
    attendeeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.card,
      borderRadius: radius.md,
      padding: 10,
      marginBottom: 8,
      borderWidth: 1,
      borderColor: colors.border,
    },
    msgBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.soft,
      paddingHorizontal: 10,
      paddingVertical: 7,
      borderRadius: radius.pill,
    },
    discussion: {
      flexDirection: 'row',
      backgroundColor: colors.card,
      borderRadius: radius.md,
      padding: 12,
      marginBottom: 8,
    },
  });
