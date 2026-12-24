import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
} from 'react-native';
import { Text, TextInput } from '../../components/Type';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Avatar, EmptyState, Loading, SectionHeader } from '../../components/ui';
import { useColors } from '../../context/ThemeContext';
import { radius, shadow } from '../../theme';
import { subscribeConversations, subscribeUsers, respondToRequest } from '../../lib/api';
import { timeAgo } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';

export default function ChatsScreen() {
  const router = useRouter();
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { user, profile, displayName } = useAuth();
  const [conversations, setConversations] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user) return undefined;
    const unsubConversations = subscribeConversations(user.uid, (list) => {
      setConversations(list);
      setLoading(false);
    });
    const unsubUsers = subscribeUsers(setUsers);
    return () => {
      unsubConversations();
      unsubUsers();
    };
  }, [user]);

  const userMap = useMemo(() => {
    const map = {};
    users.forEach((u) => {
      map[u.uid] = u;
    });
    return map;
  }, [users]);

  const otherOf = (c) => c.participants.find((p) => p !== user?.uid);
  const nameOf = (uid) => userMap[uid]?.displayName || userMap[uid]?.email || 'EventPadi user';
  const photoOf = (uid) => userMap[uid]?.photoURL || '';

  const incoming = conversations.filter((c) => c.status === 'pending' && c.requestedBy !== user?.uid);
  const outgoing = conversations.filter((c) => c.status === 'pending' && c.requestedBy === user?.uid);
  const accepted = conversations.filter((c) => c.status === 'accepted');
  const declined = conversations.filter((c) => c.status === 'declined');

  const q = search.trim().toLowerCase();
  const matches = (c) => {
    if (!q) return true;
    return `${nameOf(otherOf(c))} ${c.lastMessage || ''} ${c.eventTitle || ''}`.toLowerCase().includes(q);
  };

  const respond = async (cid, accept) => {
    setError('');
    try {
      await respondToRequest(cid, accept, { uid: user?.uid, name: displayName, photo: profile?.photoURL || user?.photoURL || '' });
    } catch (e) {
      setError('Could not answer the request. Please try again.');
    }
  };

  if (loading) return <Loading label="Loading chats..." />;

  const renderRow = (conversation) => {
    const otherUid = otherOf(conversation);
    const name = nameOf(otherUid);
    return (
      <TouchableOpacity
        key={conversation.id}
        style={styles.row}
        activeOpacity={0.85}
        onPress={() => router.push(`/chat/${conversation.id}`)}
      >
        <Avatar name={name} uri={photoOf(otherUid)} size={46} />
        <View style={{ flex: 1, marginLeft: 12 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={styles.rowName} numberOfLines={1}>{name}</Text>
            <Text style={styles.rowTime}>{timeAgo(conversation.updatedAt)}</Text>
          </View>
          {conversation.eventTitle ? (
            <Text style={styles.rowEvent} numberOfLines={1}>{conversation.eventTitle}</Text>
          ) : null}
          <Text style={styles.rowMsg} numberOfLines={1}>
            {conversation.lastMessage
              ? `${conversation.lastSenderId === user?.uid ? 'You: ' : ''}${conversation.lastMessage}`
              : 'No messages yet'}
          </Text>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <Screen>
      <View style={{ marginTop: 6, marginBottom: 12 }}>
        <Text style={styles.title}>Chats</Text>
        <Text style={styles.subtitle}>
          Chat with people going to the same event. Every request needs approval first. Messages are end-to-end encrypted.
        </Text>
      </View>

      {error ? <Text style={{ color: colors.danger, fontSize: 13, marginBottom: 10 }}>{error}</Text> : null}

      <View style={styles.searchWrap}>
        <Ionicons name="search" size={18} color={colors.muted} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search chats or events"
          placeholderTextColor={colors.muted}
          style={styles.searchInput}
        />
      </View>

      {incoming.length > 0 ? (
        <>
          <SectionHeader title={`Message requests (${incoming.length})`} />
          {incoming.filter(matches).map((c) => {
            const name = nameOf(otherOf(c));
            return (
              <View key={c.id} style={styles.requestCard}>
                <TouchableOpacity style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }} onPress={() => router.push(`/chat/${c.id}`)} activeOpacity={0.85}>
                  <Avatar name={name} uri={photoOf(otherOf(c))} size={42} />
                  <View style={{ flex: 1, marginLeft: 10 }}>
                    <Text style={styles.rowName} numberOfLines={1}>{name}</Text>
                    <Text style={styles.rowEvent} numberOfLines={1}>{c.eventTitle || 'Same event'}</Text>
                  </View>
                </TouchableOpacity>
                <View style={{ flexDirection: 'row', marginTop: 10 }}>
                  <TouchableOpacity style={styles.acceptBtn} onPress={() => respond(c.id, true)} activeOpacity={0.85}>
                    <Ionicons name="checkmark" size={15} color="#fff" />
                    <Text style={styles.acceptText}>Accept</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.declineBtn} onPress={() => respond(c.id, false)} activeOpacity={0.85}>
                    <Ionicons name="close" size={15} color={colors.danger} />
                    <Text style={[styles.acceptText, { color: colors.danger, marginLeft: 4 }]}>Decline</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })}
        </>
      ) : null}

      {accepted.length > 0 ? (
        <>
          <SectionHeader title="Chats" />
          {accepted.filter(matches).map(renderRow)}
        </>
      ) : null}

      {outgoing.length > 0 ? (
        <>
          <SectionHeader title="Waiting for a reply" />
          {outgoing.filter(matches).map(renderRow)}
        </>
      ) : null}

      {declined.length > 0 ? (
        <>
          <SectionHeader title="Declined" />
          {declined.filter(matches).map(renderRow)}
        </>
      ) : null}

      {conversations.length === 0 ? (
        <EmptyState
          icon="chatbubbles-outline"
          title="No chats yet"
          message="Open an event you are going to, find the Who is going section, and tap Message on a person to send a request."
          action={
            <TouchableOpacity onPress={() => router.push('/discover')} style={{ marginTop: 14 }} hitSlop={8}>
              <Text style={{ color: colors.primary, fontWeight: '700' }}>Browse events</Text>
            </TouchableOpacity>
          }
        />
      ) : null}
    </Screen>
  );
}

const createStyles = (colors) =>
  StyleSheet.create({
    title: { fontSize: 26, fontWeight: '800', color: colors.text },
    subtitle: { fontSize: 13, color: colors.muted, marginTop: 3, lineHeight: 18 },
    searchWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.card,
      borderRadius: radius.md,
      paddingHorizontal: 12,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: 6,
    },
    searchInput: { flex: 1, paddingVertical: 12, marginLeft: 8, fontSize: 14, color: colors.text },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.card,
      borderRadius: radius.md,
      padding: 12,
      marginBottom: 10,
      ...shadow,
    },
    rowName: { fontSize: 15, fontWeight: '700', color: colors.text, flex: 1 },
    rowEvent: { fontSize: 11, color: colors.primary, fontWeight: '600', marginTop: 2 },
    rowTime: { fontSize: 11, color: colors.muted, marginLeft: 8 },
    rowMsg: { fontSize: 13, color: colors.muted, marginTop: 3 },
    requestCard: {
      backgroundColor: colors.card,
      borderRadius: radius.md,
      padding: 12,
      marginBottom: 10,
      borderWidth: 1,
      borderColor: colors.primary,
      ...shadow,
    },
    acceptBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.success,
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: radius.pill,
      marginRight: 8,
    },
    acceptText: { color: '#fff', fontWeight: '700', fontSize: 12, marginLeft: 4 },
    declineBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      borderWidth: 1,
      borderColor: colors.danger,
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: radius.pill,
    },
  });
