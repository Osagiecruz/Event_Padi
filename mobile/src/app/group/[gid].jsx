import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  TouchableOpacity,
  StyleSheet,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Image,
  Alert,
} from 'react-native';
import { Text, TextInput } from '../../components/Type';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar, Button, Loading, Notice } from '../../components/ui';
import { radius, shadow } from '../../theme';
import { useColors } from '../../context/ThemeContext';
import {
  subscribeGroups,
  subscribeGroupMembers,
  subscribeGroupMessages,
  sendGroupMessage,
  joinGroup,
  leaveGroup,
  ensureGroupMember,
} from '../../lib/api';
import { coverFor } from '../../lib/catalog';
import { useAuth } from '../../context/AuthContext';

export default function GroupDetailScreen() {
  const { gid } = useLocalSearchParams();
  const router = useRouter();
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { user, profile, displayName } = useAuth();
  const [groups, setGroups] = useState(null);
  const [members, setMembers] = useState([]);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const listRef = useRef(null);
  const syncedRef = useRef(false);

  useEffect(() => subscribeGroups(setGroups), []);
  useEffect(() => {
    if (!gid) return undefined;
    return subscribeGroupMembers(gid, setMembers);
  }, [gid]);

  const group = useMemo(() => (groups || []).find((g) => g.id === gid), [groups, gid]);
  const joined = profile?.joinedGroupIds || [];
  const isMember = !!user && (joined.includes(gid) || members.some((m) => m.uid === user.uid));

  // People who joined before member lists existed still get a member record.
  useEffect(() => {
    if (!gid || !user || !profile || !joined.includes(gid) || syncedRef.current) return;
    syncMember();
    async function syncMember() {
      syncedRef.current = true;
      try {
        await ensureGroupMember(gid, user.uid, {
          displayName: displayName || 'EventPadi user',
          photoURL: profile?.photoURL || '',
        });
      } catch (e) {
        // The next visit tries again.
      }
    }
  }, [gid, user, profile, joined, displayName]);

  useEffect(() => {
    if (!gid || !isMember) {
      setMessages([]);
      return undefined;
    }
    return subscribeGroupMessages(gid, setMessages);
  }, [gid, isMember]);

  const toggleJoin = async () => {
    if (!user || busy) return;
    setError('');
    setBusy(true);
    try {
      if (isMember) {
        await leaveGroup(gid, user.uid);
      } else {
        await joinGroup(gid, user.uid, {
          displayName: displayName || 'EventPadi user',
          photoURL: profile?.photoURL || '',
        });
      }
    } catch (e) {
      setError('Could not update your membership. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleSend = async () => {
    const value = text.trim();
    if (!value || sending || !isMember) return;
    setError('');
    setSending(true);
    setText('');
    try {
      await sendGroupMessage(
        gid,
        { uid: user.uid, displayName: displayName || 'EventPadi user', photoURL: profile?.photoURL || '' },
        value,
        profile?.photoURL || ''
      );
    } catch (e) {
      setError('Message not sent. Check your connection and try again.');
      setText(value);
    } finally {
      setSending(false);
    }
  };

  const confirmLeave = () => {
    Alert.alert('Leave group', `Leave ${group?.name || 'this group'}?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Leave', style: 'destructive', onPress: toggleJoin },
    ]);
  };

  if (groups === null) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
        <Loading label="Loading group..." />
      </SafeAreaView>
    );
  }

  if (!group) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg, padding: 18 }}>
        <TouchableOpacity onPress={() => router.back()} hitSlop={10}>
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={{ marginTop: 24, fontSize: 16, color: colors.muted }}>This group could not be found.</Text>
      </SafeAreaView>
    );
  }

  const header = (
    <View>
      <View style={styles.coverWrap}>
        <Image
          source={{ uri: group.coverImage || coverFor(group.category) }}
          style={styles.cover}
          resizeMode="cover"
        />
        <View style={styles.coverShade} />
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()} hitSlop={8}>
          <Ionicons name="arrow-back" size={20} color="#18181B" />
        </TouchableOpacity>
        <View style={styles.coverText}>
          <Text style={styles.catPill}>{group.category}</Text>
          <Text style={styles.groupName}>{group.name}</Text>
          {group.subtitle ? <Text style={styles.groupSub}>{group.subtitle}</Text> : null}
        </View>
      </View>

      <View style={styles.infoBody}>
        <Text style={styles.metaLine}>
          {members.length} {members.length === 1 ? 'member' : 'members'}
        </Text>
        {group.description ? <Text style={styles.desc}>{group.description}</Text> : null}

        {error ? <Notice type="error" message={error} onClose={() => setError('')} /> : null}

        <Button
          title={isMember ? 'Leave group' : 'Join group'}
          variant={isMember ? 'outline' : 'primary'}
          icon={isMember ? 'exit-outline' : 'add'}
          loading={busy}
          onPress={isMember ? confirmLeave : toggleJoin}
          style={{ marginTop: 8 }}
        />

        <Text style={styles.sectionLabel}>Members ({members.length})</Text>
        {members.length === 0 ? (
          <Text style={styles.muted}>
            No members yet. Join and be the first person in this community.
          </Text>
        ) : (
          <View style={styles.memberGrid}>
            {members.map((m) => (
              <View key={m.id} style={styles.memberChip}>
                <Avatar name={m.name || 'U'} uri={m.photoURL} size={30} />
                <Text style={styles.memberName} numberOfLines={1}>
                  {m.uid === user?.uid ? 'You' : m.name || 'EventPadi user'}
                </Text>
              </View>
            ))}
          </View>
        )}

        {group.rules?.length ? (
          <>
            <Text style={styles.sectionLabel}>Group rules</Text>
            {group.rules.map((rule) => (
              <Text key={rule} style={styles.rule}>• {rule}</Text>
            ))}
          </>
        ) : null}

        <Text style={styles.sectionLabel}>Group chat</Text>
        {!isMember ? (
          <Text style={styles.muted}>Join this group to read the chat and talk with members.</Text>
        ) : messages.length === 0 ? (
          <Text style={styles.muted}>No messages yet. Say hello to the group.</Text>
        ) : null}
      </View>
    </View>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <FlatList
          ref={listRef}
          data={isMember ? messages : []}
          keyExtractor={(item) => item.id}
          ListHeaderComponent={header}
          contentContainerStyle={{ paddingBottom: 16 }}
          showsVerticalScrollIndicator={false}
          onContentSizeChange={() => isMember && messages.length > 0 && listRef.current?.scrollToEnd({ animated: true })}
          renderItem={({ item }) => {
            const mine = item.senderId === user?.uid;
            return (
              <View style={[styles.msgRow, mine && { flexDirection: 'row-reverse' }]}>
                <Avatar name={item.senderName || 'U'} uri={item.senderPhoto} size={30} />
                <View style={[styles.bubble, mine ? styles.bubbleMine : styles.bubbleOther]}>
                  {!mine ? <Text style={styles.senderName}>{item.senderName || 'EventPadi user'}</Text> : null}
                  <Text style={[styles.msgText, mine && { color: '#fff' }]}>{item.text}</Text>
                  {item.createdAt ? (
                    <Text style={[styles.msgTime, mine && { color: 'rgba(255,255,255,0.75)' }]}>
                      {new Date(item.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </Text>
                  ) : null}
                </View>
              </View>
            );
          }}
        />

        {isMember ? (
          <View style={styles.composer}>
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder="Message the group..."
              placeholderTextColor="#9CA3AF"
              style={styles.input}
              multiline
              maxLength={2000}
            />
            <TouchableOpacity
              style={[styles.sendBtn, (!text.trim() || sending) && { opacity: 0.5 }]}
              onPress={handleSend}
              disabled={!text.trim() || sending}
            >
              <Ionicons name="send" size={18} color="#fff" />
            </TouchableOpacity>
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const createStyles = (colors) =>
  StyleSheet.create({
    coverWrap: { height: 200, backgroundColor: colors.soft },
    cover: { width: '100%', height: '100%' },
    coverShade: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(12,10,30,0.38)' },
    backBtn: {
      position: 'absolute',
      top: 12,
      left: 14,
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: '#fff',
      alignItems: 'center',
      justifyContent: 'center',
    },
    coverText: { position: 'absolute', left: 16, right: 16, bottom: 14 },
    catPill: {
      alignSelf: 'flex-start',
      color: '#fff',
      backgroundColor: 'rgba(255,255,255,0.24)',
      borderRadius: radius.pill,
      paddingHorizontal: 10,
      paddingVertical: 4,
      fontSize: 11,
      fontWeight: '700',
      overflow: 'hidden',
      marginBottom: 6,
    },
    groupName: { color: '#fff', fontSize: 24, fontWeight: '800' },
    groupSub: { color: 'rgba(255,255,255,0.9)', fontSize: 13, marginTop: 3 },
    infoBody: { padding: 18 },
    metaLine: { fontSize: 13, fontWeight: '700', color: colors.primary, marginBottom: 8 },
    desc: { fontSize: 14, color: colors.text, lineHeight: 21, marginBottom: 10 },
    sectionLabel: { fontSize: 15, fontWeight: '800', color: colors.text, marginTop: 20, marginBottom: 8 },
    muted: { fontSize: 13, color: colors.muted, lineHeight: 19 },
    memberGrid: { flexDirection: 'row', flexWrap: 'wrap' },
    memberChip: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.card,
      borderRadius: radius.pill,
      paddingLeft: 4,
      paddingRight: 10,
      paddingVertical: 4,
      marginRight: 8,
      marginBottom: 8,
      borderWidth: 1,
      borderColor: colors.border,
      maxWidth: 170,
    },
    memberName: { marginLeft: 6, fontSize: 12, fontWeight: '600', color: colors.text },
    rule: { fontSize: 13, color: colors.muted, lineHeight: 21 },
    msgRow: { flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: 16, marginBottom: 10 },
    bubble: { maxWidth: '76%', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8, marginHorizontal: 8 },
    bubbleMine: { backgroundColor: colors.primary },
    bubbleOther: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, ...shadow },
    senderName: { fontSize: 11, fontWeight: '700', color: colors.primary, marginBottom: 2 },
    msgText: { fontSize: 14, color: colors.text, lineHeight: 20 },
    msgTime: { fontSize: 10, color: colors.muted, marginTop: 4, alignSelf: 'flex-end' },
    composer: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      backgroundColor: colors.card,
    },
    input: {
      flex: 1,
      maxHeight: 110,
      backgroundColor: colors.bg,
      borderRadius: 20,
      paddingHorizontal: 14,
      paddingVertical: 10,
      fontSize: 14,
      color: colors.text,
      borderWidth: 1,
      borderColor: colors.border,
    },
    sendBtn: {
      width: 42,
      height: 42,
      borderRadius: 21,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
      marginLeft: 8,
    },
  });
