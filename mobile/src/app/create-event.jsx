import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Switch, Image, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { Screen, Field, Button, Chip, Notice } from '../components/ui';
import { useColors } from '../context/ThemeContext';
import { radius } from '../theme';
import { createEvent, isVerifiedOrganizer } from '../lib/api';
import { uploadEventMedia, safeName } from '../lib/upload';
import { CATEGORIES, CITIES } from '../lib/catalog';
import { useAuth } from '../context/AuthContext';

const CATEGORY_OPTIONS = CATEGORIES.filter((c) => c.name !== 'All');
const CITY_OPTIONS = CITIES.filter((c) => c !== 'All Cities' && c !== 'Online');
const EMOJIS = ['🎉', '🎶', '💻', '🎨', '🍲', '⚽', '🚀', '🧘', '🎬', '📚'];

function dateToInput(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function quickDate(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return dateToInput(d);
}

function MediaThumb({ item, colors, onRemove }) {
  const isVideo = item.type === 'video';
  const player = useVideoPlayer(isVideo ? item.url : null, (p) => {
    if (isVideo) p.muted = true;
  });
  return (
    <View style={{ width: 104, height: 80, borderRadius: radius.sm, overflow: 'hidden', marginRight: 8, marginBottom: 8, backgroundColor: '#000' }}>
      {isVideo ? (
        <VideoView player={player} style={{ width: '100%', height: '100%' }} nativeControls={false} contentFit="cover" />
      ) : (
        <Image source={{ uri: item.url }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
      )}
      <TouchableOpacity
        onPress={onRemove}
        style={{ position: 'absolute', top: 4, right: 4, width: 22, height: 22, borderRadius: 11, backgroundColor: 'rgba(0,0,0,0.65)', alignItems: 'center', justifyContent: 'center' }}
        hitSlop={6}
      >
        <Ionicons name="close" size={13} color="#fff" />
      </TouchableOpacity>
    </View>
  );
}

export default function CreateEventScreen() {
  const router = useRouter();
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { user, profile, displayName } = useAuth();
  const [form, setForm] = useState({
    title: '',
    category: 'Community',
    emoji: '🎉',
    date: quickDate(7),
    time: '6:00 PM - 9:00 PM',
    venue: '',
    city: 'Lagos',
    price: '',
    description: '',
    isOnline: false,
  });
  const [media, setMedia] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const set = (key, value) => setForm((p) => ({ ...p, [key]: value }));
  const verified = isVerifiedOrganizer(profile);

  if (!verified) {
    const status = profile?.organizerStatus || 'none';
    const organizer = profile?.role === 'organizer' || profile?.role === 'admin';
    return (
      <Screen>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 6, marginBottom: 18 }}>
          <TouchableOpacity onPress={() => router.back()} hitSlop={10}>
            <Ionicons name="arrow-back" size={22} color={colors.text} />
          </TouchableOpacity>
          <Text style={{ fontSize: 20, fontWeight: '800', color: colors.text, marginLeft: 10 }}>Host an event</Text>
        </View>
        <View style={styles.gateCard}>
          <View style={[styles.gateIcon, { backgroundColor: colors.soft }]}>
            <Ionicons name="shield-checkmark-outline" size={24} color={colors.primary} />
          </View>
          <Text style={styles.gateTitle}>Only verified organizers can host events</Text>
          <Text style={styles.gateText}>
            {!organizer
              ? 'Your account is an event goer account. Switch to an organizer account and verify your identity to host events.'
              : status === 'pending'
                ? 'Your verification is under review. You can create events as soon as it is approved.'
                : status === 'rejected'
                  ? 'Your last verification was not approved. Open the verification page, read the reviewer note and send your details again.'
                  : 'Verify your identity and tell us about the events you plan to host. Every event is reviewed before it goes live.'}
          </Text>
          <Button
            title={organizer ? (status === 'unverified' ? 'Start verification' : 'Open verification') : 'Become an organizer'}
            onPress={() => router.replace('/organizer-verify')}
            style={{ marginTop: 16 }}
          />
        </View>
      </Screen>
    );
  }

  const pickMedia = async () => {
    setError('');
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images', 'videos'],
        allowsMultipleSelection: true,
        quality: 0.8,
      });
      if (result.canceled || !result.assets?.length) return;
      setUploading(true);
      for (const asset of result.assets) {
        const isVideo = asset.type === 'video' || (asset.mimeType || '').startsWith('video/');
        if (asset.fileSize && !isVideo && asset.fileSize > 10 * 1024 * 1024) {
          setError('One photo is larger than 10 MB and was skipped.');
          continue;
        }
        if (asset.fileSize && isVideo && asset.fileSize > 100 * 1024 * 1024) {
          setError('One video is larger than 100 MB and was skipped.');
          continue;
        }
        const name = safeName(asset.fileName || `${isVideo ? 'video' : 'photo'}-${Date.now()}`);
        const type = asset.mimeType || (isVideo ? 'video/mp4' : 'image/jpeg');
        const url = await uploadEventMedia({ uri: asset.uri, name, type });
        setMedia((list) => [...list, { type: isVideo ? 'video' : 'image', url }]);
      }
    } catch (e) {
      setError('Upload failed. Check your network and try a smaller file.');
    } finally {
      setUploading(false);
    }
  };

  const submit = async () => {
    setError('');
    if (!form.title.trim()) return setError('Give your event a title.');
    if (!form.isOnline && !form.venue.trim()) return setError('Add a venue, or mark the event as online.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.date)) return setError('Enter the date as YYYY-MM-DD.');

    const parsed = new Date(`${form.date}T18:00:00`);
    if (Number.isNaN(parsed.getTime())) return setError('That date is not valid.');
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (parsed < today) return setError('Choose a date from today onward.');
    if (form.price && (Number.isNaN(Number(form.price)) || Number(form.price) < 0)) {
      return setError('Price must be a number, or leave it empty for a free event.');
    }
    if (!form.description.trim()) return setError('Add a description of at least one sentence.');

    setBusy(true);
    try {
      const id = await createEvent(user.uid, displayName || 'EventPadi organizer', {
        title: form.title.trim(),
        category: form.category,
        emoji: form.emoji,
        dateISO: parsed.toISOString(),
        time: form.time.trim(),
        venue: form.isOnline ? 'Online event' : form.venue.trim(),
        city: form.isOnline ? 'Online' : form.city,
        price: form.price ? Number(form.price) : 0,
        description: form.description.trim(),
        isOnline: form.isOnline,
        media,
      });
      router.replace(`/event/${id}`);
    } catch (e) {
      setError('Could not create the event. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 6, marginBottom: 10 }}>
        <TouchableOpacity onPress={() => router.back()} hitSlop={10}>
          <Ionicons name="close" size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={{ fontSize: 22, fontWeight: '800', color: colors.text, marginLeft: 12 }}>
          Create an event
        </Text>
      </View>
      <Text style={styles.subtitle}>Your event goes to our review team first. It appears for everyone once it is approved.</Text>

      <Notice type="error" message={error} onClose={() => setError('')} />

      <Field
        label="Event title"
        placeholder="e.g. Lagos Game Night"
        value={form.title}
        onChangeText={(v) => set('title', v)}
      />

      <Text style={styles.label}>Category</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 6 }}>
        {CATEGORY_OPTIONS.map((c) => (
          <Chip key={c.name} label={c.name} active={form.category === c.name} onPress={() => set('category', c.name)} />
        ))}
      </ScrollView>

      <Text style={styles.label}>Event icon</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 8 }}>
        {EMOJIS.map((emoji) => (
          <TouchableOpacity
            key={emoji}
            onPress={() => set('emoji', emoji)}
            style={[styles.emojiPick, form.emoji === emoji && styles.emojiPickActive]}
          >
            <Text style={{ fontSize: 22 }}>{emoji}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
        <View>
          <Text style={styles.label}>Online event</Text>
          <Text style={{ fontSize: 12, color: colors.muted }}>People join remotely</Text>
        </View>
        <Switch
          value={form.isOnline}
          onValueChange={(v) => set('isOnline', v)}
          trackColor={{ true: colors.primary, false: '#D1D5DB' }}
        />
      </View>

      <Field
        label="Date (YYYY-MM-DD)"
        placeholder="2027-01-15"
        value={form.date}
        onChangeText={(v) => set('date', v)}
        keyboardType="numbers-and-punctuation"
      />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 8 }}>
        <Chip label="Tomorrow" onPress={() => set('date', quickDate(1))} />
        <Chip label="In 3 days" onPress={() => set('date', quickDate(3))} />
        <Chip label="Next week" onPress={() => set('date', quickDate(7))} />
        <Chip label="In 2 weeks" onPress={() => set('date', quickDate(14))} />
      </View>

      <Field
        label="Time"
        placeholder="e.g. 6:00 PM - 9:00 PM"
        value={form.time}
        onChangeText={(v) => set('time', v)}
      />

      {!form.isOnline ? (
        <>
          <Field
            label="Venue"
            placeholder="e.g. Yaba Innovation Hub"
            value={form.venue}
            onChangeText={(v) => set('venue', v)}
          />
          <Text style={styles.label}>City</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
            {CITY_OPTIONS.map((c) => (
              <Chip key={c} label={c} active={form.city === c} onPress={() => set('city', c)} />
            ))}
          </ScrollView>
        </>
      ) : null}

      <Field
        label="Ticket price (₦) — leave empty for free"
        placeholder="0"
        value={form.price}
        onChangeText={(v) => set('price', v)}
        keyboardType="numeric"
      />

      <Field
        label="Description"
        placeholder="What will happen at your event?"
        value={form.description}
        onChangeText={(v) => set('description', v)}
        multiline
      />

      <Text style={styles.label}>Photos and videos</Text>
      <Text style={{ fontSize: 12, color: colors.muted, marginBottom: 10 }}>
        Show attendees what to expect. Add photos or short videos (up to 60 MB each).
      </Text>
      {media.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {media.map((item, i) => (
            <MediaThumb
              key={`${item.url}-${i}`}
              item={item}
              colors={colors}
              onRemove={() => setMedia((list) => list.filter((_, index) => index !== i))}
            />
          ))}
        </View>
      ) : null}
      <TouchableOpacity style={styles.uploadBox} onPress={pickMedia} disabled={uploading} activeOpacity={0.85}>
        <Ionicons name="cloud-upload-outline" size={20} color={colors.primary} />
        <Text style={styles.uploadText}>{uploading ? 'Uploading...' : 'Choose photos or videos'}</Text>
      </TouchableOpacity>

      <View style={styles.reviewNote}>
        <Ionicons name="time-outline" size={16} color={colors.primary} />
        <Text style={{ flex: 1, marginLeft: 8, fontSize: 12, color: colors.muted, lineHeight: 17 }}>
          After you submit, the review team checks the event. Follow its status in your organizer dashboard.
        </Text>
      </View>

      <Button title="Submit for review" icon="megaphone-outline" onPress={submit} loading={busy} disabled={uploading} />
      <Button title="Cancel" variant="outline" onPress={() => router.back()} style={{ marginTop: 10 }} />
    </Screen>
  );
}

const createStyles = (colors) =>
  StyleSheet.create({
    subtitle: { fontSize: 13, color: colors.muted, lineHeight: 19, marginBottom: 16 },
    label: { fontSize: 13, fontWeight: '600', color: colors.text, marginBottom: 6 },
    emojiPick: {
      width: 44,
      height: 44,
      borderRadius: 12,
      backgroundColor: colors.card,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: 8,
      marginBottom: 8,
      borderWidth: 1,
      borderColor: colors.border,
    },
    emojiPickActive: { borderColor: colors.primary, backgroundColor: colors.soft },
    uploadBox: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderStyle: 'dashed',
      borderColor: colors.border,
      borderRadius: radius.md,
      padding: 16,
      marginBottom: 14,
      backgroundColor: colors.card,
    },
    uploadText: { marginLeft: 8, fontSize: 14, color: colors.text, fontWeight: '700' },
    reviewNote: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      backgroundColor: colors.soft,
      borderRadius: radius.md,
      padding: 12,
      marginBottom: 14,
    },
    gateCard: {
      backgroundColor: colors.card,
      borderRadius: radius.lg,
      padding: 20,
      borderWidth: 1,
      borderColor: colors.border,
    },
    gateIcon: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
    gateTitle: { fontSize: 19, fontWeight: '800', color: colors.text },
    gateText: { fontSize: 13, color: colors.muted, lineHeight: 19, marginTop: 6 },
  });
