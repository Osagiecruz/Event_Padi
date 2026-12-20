import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Modal,
  Pressable,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Field, Button, Chip, Notice, EmptyState, Loading } from '../../components/ui';
import { useColors, radius, shadow, CATEGORY_COLORS  } from '../../theme';
import { subscribeGroups, createGroup, toggleListField } from '../../lib/api';
import { CATEGORIES } from '../../lib/catalog';
import { useAuth } from '../../context/AuthContext';

const EMOJIS = ['👥', '🎉', '🚀', '🎨', '🎧', '⚽', '📚', '🍲', '💡', '🥾'];
const GROUP_CATEGORIES = CATEGORIES.filter((c) => c.name !== 'All');

export default function CommunityScreen() {
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { user, profile, displayName } = useAuth();
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    name: '',
    subtitle: '',
    description: '',
    category: 'Community',
    emoji: '👥',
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

  const joined = profile?.joinedGroupIds || [];

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return groups;
    return groups.filter((g) =>
      `${g.name} ${g.subtitle} ${g.description} ${g.category}`.toLowerCase().includes(q)
    );
  }, [groups, search]);

  const toggleJoin = async (group) => {
    if (!user) return;
    const isJoined = joined.includes(group.id);
    try {
      await toggleListField(user.uid, 'joinedGroupIds', group.id, !isJoined);
      if (selected && selected.id === group.id) {
        // keep modal text in sync through the profile subscription
      }
    } catch (e) {
      Alert.alert('Could not update group', 'Please check your connection and try again.');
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
      });
      await toggleListField(user.uid, 'joinedGroupIds', id, true);
      setCreateOpen(false);
      setForm({ name: '', subtitle: '', description: '', category: 'Community', emoji: '👥' });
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
          const color = CATEGORY_COLORS[group.category] || colors.primary;
          return (
            <TouchableOpacity key={group.id} activeOpacity={0.9} style={styles.card} onPress={() => setSelected(group)}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <View style={[styles.emojiBox, { backgroundColor: color + '18' }]}>
                  <Text style={{ fontSize: 24 }}>{group.emoji}</Text>
                </View>
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={styles.groupName}>{group.name}</Text>
                  <Text style={styles.groupSub} numberOfLines={1}>{group.subtitle}</Text>
                  <Text style={styles.groupMeta}>
                    {group.category} · {(group.memberCount + (isJoined && group.source !== 'custom' ? 1 : 0)).toLocaleString()} members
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
            </TouchableOpacity>
          );
        })
      )}

      {/* Group details modal */}
      <Modal visible={!!selected} transparent animationType="slide" onRequestClose={() => setSelected(null)}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            {selected ? (
              <ScrollView showsVerticalScrollIndicator={false}>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 14 }}>
                  <Text style={{ fontSize: 40 }}>{selected.emoji}</Text>
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={styles.sheetTitle}>{selected.name}</Text>
                    <Text style={styles.groupSub}>{selected.subtitle}</Text>
                  </View>
                  <Pressable onPress={() => setSelected(null)} hitSlop={10}>
                    <Ionicons name="close" size={22} color={colors.muted} />
                  </Pressable>
                </View>
                <Text style={styles.descFull}>{selected.description}</Text>

                <Text style={styles.sheetLabel}>Group rules</Text>
                {(selected.rules || []).map((rule) => (
                  <Text key={rule} style={styles.rule}>• {rule}</Text>
                ))}

                <Button
                  title={joined.includes(selected.id) ? 'Leave group' : 'Join group'}
                  variant={joined.includes(selected.id) ? 'outline' : 'primary'}
                  icon={joined.includes(selected.id) ? 'exit-outline' : 'add'}
                  onPress={() => toggleJoin(selected)}
                  style={{ marginTop: 18 }}
                />
              </ScrollView>
            ) : null}
          </View>
        </View>
      </Modal>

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
              <Text style={styles.label}>Group icon</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 14 }}>
                {EMOJIS.map((emoji) => (
                  <TouchableOpacity
                    key={emoji}
                    onPress={() => setForm((p) => ({ ...p, emoji }))}
                    style={[styles.emojiPick, form.emoji === emoji && styles.emojiPickActive]}
                  >
                    <Text style={{ fontSize: 22 }}>{emoji}</Text>
                  </TouchableOpacity>
                ))}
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
    padding: 14,
    marginBottom: 12,
    ...shadow,
  },
  emojiBox: { width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  groupName: { fontSize: 16, fontWeight: '800', color: colors.text },
  groupSub: { fontSize: 12, color: colors.muted, marginTop: 2 },
  groupMeta: { fontSize: 11, color: colors.muted, marginTop: 4 },
  joinBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.pill,
  },
  joinedBtn: { backgroundColor: colors.soft },
  joinText: { color: '#fff', fontWeight: '700', fontSize: 12 },
  desc: { fontSize: 13, color: colors.muted, lineHeight: 19, marginTop: 10 },
  descFull: { fontSize: 14, color: colors.text, lineHeight: 21 },
  backdrop: { flex: 1, backgroundColor: 'rgba(17, 12, 46, 0.5)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    maxHeight: '88%',
  },
  sheetTitle: { fontSize: 20, fontWeight: '800', color: colors.text },
  sheetLabel: { fontSize: 13, fontWeight: '700', color: colors.text, marginTop: 16, marginBottom: 6 },
  rule: { fontSize: 13, color: colors.muted, lineHeight: 21 },
  label: { fontSize: 13, fontWeight: '600', color: colors.text, marginBottom: 6 },
  emojiPick: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  emojiPickActive: { borderColor: colors.primary, backgroundColor: colors.soft },
});
