import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
  Switch,
  Image,
} from 'react-native';
import { Text } from '../../components/Type';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { Screen, Avatar, Button, Field, Notice, SectionHeader, EmptyState, Chip } from '../../components/ui';
import EventCard from '../../components/EventCard';
import { useColors, useTheme } from '../../context/ThemeContext';
import { radius, shadow } from '../../theme';
import {
  subscribeEvents, subscribeGroups, toggleListField, leaveGroup, EVENT_STATUS_LABEL, ORGANIZER_STATUS_LABEL,
} from '../../lib/api';
import { uploadEventMedia } from '../../lib/upload';
import { coverFor, INTERESTS } from '../../lib/catalog';
import { useAuth } from '../../context/AuthContext';

export default function ProfileScreen() {
  const router = useRouter();
  const colors = useColors();
  const { isDark, toggleTheme } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { user, profile, displayName, saveProfile, signOut } = useAuth();
  const [events, setEvents] = useState([]);
  const [groups, setGroups] = useState([]);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ displayName: '', city: '', bio: '', interests: [] });
  const [busy, setBusy] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => subscribeEvents(setEvents, undefined, user?.uid), [user?.uid]);
  useEffect(() => subscribeGroups(setGroups), []);

  const saved = profile?.favoriteEventIds || [];
  const going = profile?.rsvpEventIds || [];
  const joined = profile?.joinedGroupIds || [];

  const savedEvents = useMemo(() => events.filter((e) => saved.includes(e.id)), [events, saved]);
  const goingEvents = useMemo(() => events.filter((e) => going.includes(e.id)), [events, going]);
  const myGroups = useMemo(() => groups.filter((g) => joined.includes(g.id)), [groups, joined]);
  const hostedEvents = useMemo(
    () => events.filter((e) => e.createdBy && e.createdBy === user?.uid),
    [events, user]
  );

  const role = profile?.role || 'attendee';
  const organizer = role === 'organizer' || role === 'admin';
  const admin = role === 'admin';
  const status = profile?.organizerStatus || 'none';

  const startEdit = () => {
    setForm({
      displayName: profile?.displayName || displayName || '',
      city: profile?.city || '',
      bio: profile?.bio || '',
      interests: profile?.interests || [],
    });
    setError('');
    setEditing(true);
  };

  const submitEdit = async () => {
    if (!form.displayName.trim()) return setError('Name cannot be empty.');
    setBusy(true);
    setError('');
    try {
      await saveProfile({
        displayName: form.displayName.trim(),
        city: form.city.trim(),
        bio: form.bio.trim(),
        interests: form.interests,
      });
      setEditing(false);
      setNotice('Profile updated.');
    } catch (e) {
      setError('Could not save your profile. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const pickPhoto = async () => {
    if (!user || photoBusy) return;
    setNotice('');
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Photo access needed', 'Allow photo access to choose a profile picture.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.7,
      });
      if (result.canceled || !result.assets?.length) return;
      setPhotoBusy(true);
      const asset = result.assets[0];
      const url = await uploadEventMedia({
        uri: asset.uri,
        name: asset.fileName || 'profile.jpg',
        type: asset.mimeType || 'image/jpeg',
      });
      await saveProfile({ photoURL: url });
      setNotice('Profile photo updated.');
    } catch (e) {
      Alert.alert(
        'Photo upload failed',
        e?.message || 'Check your connection and try again.'
      );
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleLeaveGroup = (group) => {
    Alert.alert('Leave group', `Leave ${group.name}?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Leave',
        style: 'destructive',
        onPress: () => leaveGroup(group.id, user.uid).catch(() => {}),
      },
    ]);
  };

  const handleSignOut = () => {
    Alert.alert('Sign out', 'Do you want to sign out of EventPadi?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign out',
        style: 'destructive',
        onPress: async () => {
          await signOut();
          router.replace('/');
        },
      },
    ]);
  };

  const toggleFavorite = async (event) => {
    try {
      await toggleListField(user.uid, 'favoriteEventIds', event.id, !saved.includes(event.id));
    } catch (e) {}
  };

  return (
    <Screen>
      <View style={styles.header}>
        <TouchableOpacity activeOpacity={0.85} onPress={pickPhoto}>
          <Avatar name={displayName || 'U'} uri={profile?.photoURL} size={68} />
          <View style={styles.cameraBadge}>
            <Ionicons name="camera" size={13} color="#fff" />
          </View>
        </TouchableOpacity>
        <View style={{ flex: 1, marginLeft: 14 }}>
          <Text style={styles.name}>{displayName || 'EventPadi user'}</Text>
          <Text style={styles.email}>{user?.email}</Text>
          {profile?.city ? (
            <Text style={styles.city}>
              <Ionicons name="location-outline" size={12} color={colors.muted} /> {profile.city}
            </Text>
          ) : null}
        </View>
      </View>

      <Button
        title={profile?.photoURL ? 'Change profile photo' : 'Add a profile photo'}
        variant="outline"
        icon="camera-outline"
        loading={photoBusy}
        onPress={pickPhoto}
        style={{ marginBottom: 10 }}
      />

      {profile?.bio ? <Text style={styles.bio}>{profile.bio}</Text> : null}

      {profile?.interests?.length ? (
        <View style={styles.interestRow}>
          {profile.interests.slice(0, 6).map((name) => (
            <View key={name} style={styles.interestPill}>
              <Text style={styles.interestPillText}>{name}</Text>
            </View>
          ))}
          {profile.interests.length > 6 ? (
            <View style={styles.interestPill}>
              <Text style={styles.interestPillText}>+{profile.interests.length - 6} more</Text>
            </View>
          ) : null}
        </View>
      ) : null}

      <Notice type="success" message={notice && !editing ? notice : ''} onClose={() => setNotice('')} />

      <View style={styles.stats}>
        <Stat styles={styles} label="Going" value={going.length} />
        <Stat styles={styles} label="Saved" value={saved.length} />
        <Stat styles={styles} label="Groups" value={joined.length} />
      </View>

      {/* Account type */}
      <View style={styles.roleCard}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <View style={[styles.roleIcon, { backgroundColor: colors.soft }]}>
            <Ionicons name={organizer ? 'megaphone-outline' : 'party-popper-outline'} size={18} color={colors.primary} />
          </View>
          <View style={{ flex: 1, marginLeft: 10 }}>
            <Text style={styles.roleTitle}>{admin ? 'Admin' : organizer ? 'Event organizer' : 'Event goer'}</Text>
            <Text style={styles.roleSub}>
              {organizer
                ? `Verification: ${status === 'verified' ? 'Verified' : ORGANIZER_STATUS_LABEL[status] || status}`
                : 'Only verified organizers can host events.'}
            </Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 12 }}>
          {organizer ? (
            <Button title="Dashboard" small variant="outline" icon="stats-chart-outline" onPress={() => router.push('/organizer')} style={{ marginRight: 8, marginBottom: 8 }} />
          ) : null}
          {!admin ? (
            <Button
              title={organizer ? 'Verification' : 'Become an organizer'}
              small
              variant="outline"
              icon="shield-checkmark-outline"
              onPress={() => router.push('/organizer-verify')}
              style={{ marginBottom: 8 }}
            />
          ) : null}
        </View>
      </View>

      {/* Appearance */}
      <View style={styles.toggleRow}>
        <Ionicons name={isDark ? 'moon' : 'sunny-outline'} size={20} color={colors.primary} />
        <View style={{ flex: 1, marginLeft: 10 }}>
          <Text style={styles.roleTitle}>Dark mode</Text>
          <Text style={styles.roleSub}>{isDark ? 'Dark theme is on' : 'Light theme is on'}</Text>
        </View>
        <Switch value={isDark} onValueChange={toggleTheme} trackColor={{ true: colors.primary, false: '#D1D5DB' }} />
      </View>

      {editing ? (
        <View style={styles.editCard}>
          <Notice type="error" message={error} onClose={() => setError('')} />
          <Field
            label="Display name"
            value={form.displayName}
            onChangeText={(dn) => setForm((p) => ({ ...p, displayName: dn }))}
          />
          <Field
            label="City"
            placeholder="e.g. Lagos"
            value={form.city}
            onChangeText={(city) => setForm((p) => ({ ...p, city }))}
          />
          <Field
            label="Bio"
            placeholder="A little about you"
            value={form.bio}
            onChangeText={(bio) => setForm((p) => ({ ...p, bio }))}
            multiline
          />
          <Text style={styles.interestLabel}>Your interests and hobbies</Text>
          <Text style={styles.interestHint}>
            Pick what you enjoy. Events that match show first in your feed. You can still browse all other events.
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 8 }}>
            {INTERESTS.map((item) => (
              <Chip
                key={item.name}
                label={item.name}
                active={form.interests.includes(item.name)}
                onPress={() =>
                  setForm((p) => ({
                    ...p,
                    interests: p.interests.includes(item.name)
                      ? p.interests.filter((n) => n !== item.name)
                      : [...p.interests, item.name],
                  }))
                }
              />
            ))}
          </View>
          <Button title="Save changes" onPress={submitEdit} loading={busy} />
          <Button title="Cancel" variant="outline" onPress={() => setEditing(false)} style={{ marginTop: 8 }} />
        </View>
      ) : (
        <Button title="Edit profile" variant="outline" icon="create-outline" onPress={startEdit} style={{ marginBottom: 8 }} />
      )}

      <SectionHeader title="Going to" />
      {goingEvents.length === 0 ? (
        <EmptyState
          icon="ticket-outline"
          title="No events booked yet"
          message="Find an event you like and tap Reserve your spot."
          action={
            <Button
              title="Discover events"
              small
              style={{ marginTop: 14 }}
              onPress={() => router.push('/discover')}
            />
          }
        />
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -18 }} contentContainerStyle={{ paddingHorizontal: 18 }}>
          {goingEvents.map((event) => (
            <EventCard key={event.id} event={event} compact onPress={() => router.push(`/event/${event.id}`)} />
          ))}
        </ScrollView>
      )}

      <SectionHeader title="Saved events" />
      {savedEvents.length === 0 ? (
        <Text style={styles.mutedText}>Tap the heart on any event to save it here.</Text>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -18 }} contentContainerStyle={{ paddingHorizontal: 18 }}>
          {savedEvents.map((event) => (
            <EventCard
              key={event.id}
              event={event}
              compact
              isFavorite
              onToggleFavorite={() => toggleFavorite(event)}
              onPress={() => router.push(`/event/${event.id}`)}
            />
          ))}
        </ScrollView>
      )}

      {hostedEvents.length > 0 ? (
        <>
          <SectionHeader title="Events you host" />
          {hostedEvents.map((event) => (
            <TouchableOpacity
              key={event.id}
              style={styles.hostRow}
              activeOpacity={0.85}
              onPress={() => router.push(`/event/${event.id}`)}
            >
              <Image
                source={{ uri: event.coverImage || coverFor(event.category) }}
                style={styles.thumb}
                resizeMode="cover"
              />
              <View style={{ flex: 1, marginLeft: 10 }}>
                <Text style={{ fontWeight: '700', color: colors.text }} numberOfLines={1}>{event.title}</Text>
                <Text style={{ fontSize: 12, color: colors.muted }}>{EVENT_STATUS_LABEL[event.status] || event.status}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.muted} />
            </TouchableOpacity>
          ))}
        </>
      ) : null}

      <SectionHeader title="My groups" />
      {myGroups.length === 0 ? (
        <Text style={styles.mutedText}>You have not joined any groups yet.</Text>
      ) : (
        myGroups.map((group) => (
          <TouchableOpacity
            key={group.id}
            style={styles.groupRow}
            activeOpacity={0.85}
            onPress={() => router.push(`/group/${group.id}`)}
          >
            <Image
              source={{ uri: group.coverImage || coverFor(group.category) }}
              style={styles.thumb}
              resizeMode="cover"
            />
            <View style={{ flex: 1, marginLeft: 10 }}>
              <Text style={{ fontWeight: '700', color: colors.text }}>{group.name}</Text>
              <Text style={{ fontSize: 12, color: colors.muted }}>{group.subtitle}</Text>
            </View>
            <TouchableOpacity
              style={styles.leaveBtn}
              onPress={() => handleLeaveGroup(group)}
            >
              <Text style={{ color: colors.danger, fontWeight: '600', fontSize: 12 }}>Leave</Text>
            </TouchableOpacity>
          </TouchableOpacity>
        ))
      )}

      <Button
        title="Sign out"
        variant="outline"
        icon="log-out-outline"
        onPress={handleSignOut}
        style={{ marginTop: 26 }}
      />
      <Text style={styles.version}>EventPadi · Mobile v1.1</Text>
    </Screen>
  );
}

function Stat({ styles, label, value }) {
  return (
    <View style={styles.statBox}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const createStyles = (colors) =>
  StyleSheet.create({
    header: { flexDirection: 'row', alignItems: 'center', marginTop: 10, marginBottom: 12 },
    cameraBadge: {
      position: 'absolute',
      right: -2,
      bottom: -2,
      width: 24,
      height: 24,
      borderRadius: 12,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 2,
      borderColor: colors.bg,
    },
    thumb: { width: 40, height: 40, borderRadius: 10, backgroundColor: colors.soft },
    name: { fontSize: 22, fontWeight: '800', color: colors.text },
    email: { fontSize: 13, color: colors.muted, marginTop: 2 },
    city: { fontSize: 12, color: colors.muted, marginTop: 4 },
    bio: { fontSize: 14, color: colors.text, lineHeight: 20, marginBottom: 12 },
    interestRow: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 12 },
    interestPill: {
      backgroundColor: colors.soft,
      borderRadius: radius.pill,
      paddingHorizontal: 10,
      paddingVertical: 4,
      marginRight: 6,
      marginBottom: 6,
    },
    interestPillText: { fontSize: 11, fontWeight: '600', color: colors.primary },
    interestLabel: { fontSize: 13, fontWeight: '600', color: colors.text, marginBottom: 4 },
    interestHint: { fontSize: 12, color: colors.muted, lineHeight: 17, marginBottom: 10 },
    stats: { flexDirection: 'row', marginBottom: 16 },
    statBox: {
      flex: 1,
      backgroundColor: colors.card,
      borderRadius: radius.md,
      paddingVertical: 12,
      alignItems: 'center',
      marginRight: 8,
      borderWidth: 1,
      borderColor: colors.border,
      ...shadow,
    },
    statValue: { fontSize: 20, fontWeight: '800', color: colors.primary },
    statLabel: { fontSize: 12, color: colors.muted, marginTop: 2 },
    roleCard: {
      backgroundColor: colors.card,
      borderRadius: radius.lg,
      padding: 14,
      marginBottom: 12,
      borderWidth: 1,
      borderColor: colors.border,
      ...shadow,
    },
    roleIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
    roleTitle: { fontSize: 15, fontWeight: '800', color: colors.text },
    roleSub: { fontSize: 12, color: colors.muted, marginTop: 2, lineHeight: 17 },
    toggleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.card,
      borderRadius: radius.lg,
      padding: 14,
      marginBottom: 14,
      borderWidth: 1,
      borderColor: colors.border,
    },
    editCard: {
      backgroundColor: colors.card,
      borderRadius: radius.lg,
      padding: 14,
      marginTop: 4,
      marginBottom: 8,
      ...shadow,
    },
    mutedText: { fontSize: 13, color: colors.muted, lineHeight: 19, marginBottom: 8 },
    hostRow: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.card,
      borderRadius: radius.md,
      padding: 12,
      marginBottom: 8,
      borderWidth: 1,
      borderColor: colors.border,
    },
    groupRow: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.card,
      borderRadius: radius.md,
      padding: 12,
      marginBottom: 8,
      borderWidth: 1,
      borderColor: colors.border,
    },
    leaveBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill, backgroundColor: 'rgba(239,68,68,0.14)' },
    version: { textAlign: 'center', color: colors.muted, fontSize: 11, marginTop: 18 },
  });
