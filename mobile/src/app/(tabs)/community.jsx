import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Modal,
  Pressable,
  Alert,
  Image,
} from 'react-native';
import { Text, TextInput } from '../../components/Type';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Screen, Field, Button, Chip, Notice, EmptyState, Loading } from '../../components/ui';
import { radius, shadow } from '../../theme';
import { useColors } from '../../context/ThemeContext';
import {
  subscribeGroups,
  subscribeGroupMemberCounts,
  createGroup,
  joinGroup,
  leaveGroup,
} from '../../lib/api';
import { CATEGORIES, coverFor } from '../../lib/catalog';
import { useAuth } from '../../context/AuthContext';

const GROUP_CATEGORIES = CATEGORIES.filter((c) => c.name !== 'All');

export default function CommunityScreen() {
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const router = useRouter();
  const { user, profile, displayName } = useAuth();
  const [groups, setGroups] = useState([]);
  const [counts, setCounts] = useState({});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    name: '',
    subtitle: '',
    description: '',
    category: 'Community',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(
    () =>
      subscribeGroups((list) => {
        setGroups(list);
        setLoading(false);
      }),
    []
  );

  useEffect(() => subscribeGroupMemberCounts(setCounts), []);

  const joined = profile?.joinedGroupIds || [];

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return groups;
    return groups.filter((g) =>
      `${g.name} ${g.subtitle} ${g.description} ${g.category}`.toLowerCase().includes(q)
    );
  }, [groups, search]);

  const memberProfile = () => ({
    displayName: displayName || 'EventPadi user',
    photoURL: profile?.photoURL || '',
  });

  const toggleJoin = async (group) => {
    if (!user) return;
    const isJoined = joined.includes(group.id);
    try {
      if (isJoined) {
        await leaveGroup(group.id, user.uid);
      } else {
        await joinGroup(group.id, user.uid, memberProfile());
      }
    } catch (e) {
      Alert.alert(
        'Could not update group',
        'Please check your connection and try again. If this is a new group, the Firestore rules may need to be published.'
      );
    }
  };

  const submitGroup = async () => {
    setError('');
    if (!form.name.trim()) return setError('Give your group a name.');
    if (!form.description.trim()) return setError('Add a short description so people know what it is about.');
    setBusy(true);
    try {
      const id = await createGroup(user.uid, displayName || 'EventPadi user', {
        ...form,
        name: form.name.trim(),
        subtitle: form.subtitle.trim() || 'New community group',
        description: form.description.trim(),
        coverImage: coverFor(form.category),
      });
      await joinGroup(id, user.uid, memberProfile());
      setCreateOpen(false);
      setForm({ name: '', subtitle: '', description: '', category: 'Community' });
      router.push(`/group/${id}`);
    } catch (e) {
      setError('Could not create the group. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <Loading label="Loading communities..." />;

  return (
    <Screen>
      <View style={styles.headRow}>
        <View>
          <Text style={styles.title}>Community</Text>
          <Text style={styles.subtitle}>Find your people, share the experience</Text>
        </View>
        <TouchableOpacity style={styles.addBtn} onPress={() => setCreateOpen(true)}>
          <Ionicons name="add" size={18} color="#fff" />
          <Text style={{ color: '#fff', fontWeight: '700', marginLeft: 4 }}>Create</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.searchWrap}>
        <Ionicons name="search" size={18} color={colors.muted} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search groups"
          placeholderTextColor="#9CA3AF"
          style={styles.searchInput}
        />
      </View>

      {filtered.length === 0 ? (
        <EmptyState
          icon="people-outline"
          title="No groups found"
          message="Try another search or create a new group for your people."
        />
      ) : (
        filtered.map((group) => {
          const isJoined = joined.includes(group.id);
          const count = counts[group.id] || 0;
          return (
            <TouchableOpacity
              key={group.id}
              activeOpacity={0.9}
              style={styles.card}
              onPress={() => router.push(`/group/${group.id}`)}
            >
              <Image
                source={{ uri: group.coverImage || coverFor(group.category) }}
                style={styles.cover}
                resizeMode="cover"
              />
              <View style={styles.cardBody}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.groupName}>{group.name}</Text>
                    <Text style={styles.groupSub} numberOfLines={1}>{group.subtitle}</Text>
                    <Text style={styles.groupMeta}>
                      {group.category} · {count} {count === 1 ? 'member' : 'members'}
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={[styles.joinBtn, isJoined && styles.joinedBtn]}
                    onPress={() => toggleJoin(group)}
                  >
                    <Text style={[styles.joinText, isJoined && { color: colors.primary }]}>
                      {isJoined ? 'Joined' : 'Join'}
                    </Text>
                  </TouchableOpacity>
                </View>
                <Text style={styles.desc} numberOfLines={2}>{group.description}</Text>
              </View>
            </TouchableOpacity>
          );
        })
      )}

      {/* Create group modal */}
      <Modal visible={createOpen} transparent animationType="slide" onRequestClose={() => setCreateOpen(false)}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                <Text style={styles.sheetTitle}>Create a group</Text>
                <Pressable onPress={() => setCreateOpen(false)} hitSlop={10}>
                  <Ionicons name="close" size={22} color={colors.muted} />
                </Pressable>
              </View>
              <Notice type="error" message={error} onClose={() => setError('')} />
              <Field
                label="Group name"
                placeholder="e.g. Lagos Photographers"
                value={form.name}
                onChangeText={(name) => setForm((p) => ({ ...p, name }))}
              />
              <Field
                label="Short tagline"
                placeholder="What is this group about?"
                value={form.subtitle}
                onChangeText={(subtitle) => setForm((p) => ({ ...p, subtitle }))}
              />
              <Field
                label="Description"
                placeholder="Tell people what to expect"
                value={form.description}
                onChangeText={(description) => setForm((p) => ({ ...p, description }))}
                multiline
              />
              <Text style={styles.label}>Category</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
                {GROUP_CATEGORIES.map((c) => (
                  <Chip
                    key={c.name}
                    label={c.name}
                    active={form.category === c.name}
                    onPress={() => setForm((p) => ({ ...p, category: c.name }))}
                  />
                ))}
              </ScrollView>
              <View style={styles.previewRow}>
                <Image source={{ uri: coverFor(form.category) }} style={styles.previewImg} resizeMode="cover" />
                <Text style={styles.previewText}>This photo will be the cover for your group.</Text>
              </View>
              <Button title="Create group" onPress={submitGroup} loading={busy} />
            </ScrollView>
          </View>
        </View>
      </Modal>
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
    marginBottom: 14,
  },
  searchInput: { flex: 1, paddingVertical: 12, marginLeft: 8, fontSize: 14, color: colors.text },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    overflow: 'hidden',
    marginBottom: 14,
    ...shadow,
  },
  cover: { width: '100%', height: 110, backgroundColor: colors.soft },
  cardBody: { padding: 14 },
  groupName: { fontSize: 16, fontWeight: '800', color: colors.text },
  groupSub: { fontSize: 12, color: colors.muted, marginTop: 2 },
  groupMeta: { fontSize: 11, color: colors.muted, marginTop: 4, fontWeight: '600' },
  joinBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.pill,
  },
  joinedBtn: { backgroundColor: colors.soft },
  joinText: { color: '#fff', fontWeight: '700', fontSize: 12 },
  desc: { fontSize: 13, color: colors.muted, lineHeight: 19, marginTop: 10 },
  backdrop: { flex: 1, backgroundColor: 'rgba(17, 12, 46, 0.5)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    maxHeight: '88%',
  },
  sheetTitle: { fontSize: 20, fontWeight: '800', color: colors.text },
  label: { fontSize: 13, fontWeight: '600', color: colors.text, marginBottom: 6 },
  previewRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  previewImg: { width: 54, height: 40, borderRadius: 10, backgroundColor: colors.soft },
  previewText: { flex: 1, marginLeft: 10, fontSize: 12, color: colors.muted, lineHeight: 17 },
});
