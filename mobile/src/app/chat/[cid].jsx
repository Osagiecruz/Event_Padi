import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  TouchableOpacity,
  StyleSheet,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
} from 'react-native';
import { Text, TextInput } from '../../components/Type';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar, Notice, Loading, EmptyState } from '../../components/ui';
import { useColors } from '../../context/ThemeContext';
import { radius } from '../../theme';
import {
  subscribeConversation,
  subscribeMessages,
  subscribeUsers,
  sendMessage,
  respondToRequest,
} from '../../lib/api';
import { formatTime, formatDate } from '../../lib/format';
import { MAX_MESSAGE_LENGTH } from '../../lib/chatCrypto';
import { useAuth } from '../../context/AuthContext';
import { auth } from '../../lib/firebase';

export default function ChatScreen() {
  const { cid } = useLocalSearchParams();
  const router = useRouter();
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { user, profile, displayName } = useAuth();
  const [convo, setConvo] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [messages, setMessages] = useState([]);
  const [users, setUsers] = useState([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const listRef = useRef(null);

  useEffect(() => subscribeUsers(setUsers), []);
  useEffect(() => {
    if (!cid) return undefined;
    return subscribeConversation(cid, (data) => {
      setConvo(data);
      setLoaded(true);
    });
  }, [cid]);

  useEffect(() => {
    if (!cid || !convo) {
      setMessages([]);
      return undefined;
    }
    return subscribeMessages(cid, setMessages);
  }, [cid, convo?.status]);

  const otherUid = convo ? convo.participants.find((p) => p !== user?.uid) : null;
  const other = useMemo(() => users.find((u) => u.uid === otherUid), [users, otherUid]);
  const otherName = other?.displayName || other?.email || 'EventPadi user';

  const isReceiver = convo && convo.status === 'pending' && convo.requestedBy !== user?.uid;
  const canSend = convo && (convo.status === 'accepted' || (convo.status === 'pending' && convo.requestedBy === user?.uid));

  const handleSend = async () => {
    const value = text.trim();
    if (!value || !cid || sending || !canSend) return;
    setError('');
    setSending(true);
    setText('');
    try {
      let pushToken = '';
      try {
        pushToken = (await auth.currentUser?.getIdToken()) || '';
      } catch {
        pushToken = '';
      }
      await sendMessage(cid, user.uid, value, {
        pushToken,
        apiBase: process.env.EXPO_PUBLIC_API_BASE_URL || '',
      });
    } catch (e) {
      setError(
        e?.code === 'chat/no-key' || e?.code === 'chat/too-long' || e?.code === 'chat/not-found'
          ? e.message
          : 'Message not sent. Check your connection and try again.'
      );
      setText(value);
    } finally {
      setSending(false);
    }
  };

  const respond = async (accept) => {
    setError('');
    try {
      await respondToRequest(cid, accept, { uid: user?.uid, name: displayName, photo: profile?.photoURL || user?.photoURL || '' });
    } catch (e) {
      setError('Could not answer the request. Please try again.');
    }
  };

  if (!loaded) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
        <Header styles={styles} colors={colors} otherName={otherName} otherPhoto={other?.photoURL} onBack={() => router.back()} />
        <Loading label="Opening chat..." />
      </SafeAreaView>
    );
  }

  if (!convo) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
        <Header styles={styles} colors={colors} otherName="Chat" onBack={() => router.back()} />
        <EmptyState icon="chatbubbles-outline" title="Chat not found" message="This chat is no longer available." />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Header styles={styles} colors={colors} otherName={otherName} otherPhoto={other?.photoURL} subtitle={convo.eventTitle || 'Direct message'} onBack={() => router.back()} />

        {convo.eventTitle ? (
          <View style={styles.eventBar}>
            <Ionicons name="calendar-outline" size={13} color={colors.primary} />
            <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 12, marginLeft: 6, flex: 1 }} numberOfLines={1}>
              About: {convo.eventTitle}
            </Text>
          </View>
        ) : null}

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingTop: 6, paddingHorizontal: 14 }}>
          <Ionicons name="lock-closed" size={11} color={colors.success || '#059669'} />
          <Text style={{ color: colors.muted, fontSize: 11, marginLeft: 4 }}>Messages are end-to-end encrypted</Text>
        </View>

        {error ? (
          <View style={{ paddingHorizontal: 14, paddingTop: 8 }}>
            <Notice type="error" message={error} onClose={() => setError('')} />
          </View>
        ) : null}

        {isReceiver ? (
          <View style={styles.requestBar}>
            <Text style={{ color: colors.text, fontSize: 13, flex: 1, lineHeight: 18 }}>
              {otherName} asked to message you about this event. Accept to reply, or decline.
            </Text>
            <TouchableOpacity style={styles.acceptBtn} onPress={() => respond(true)} activeOpacity={0.85}>
              <Ionicons name="checkmark" size={15} color="#fff" />
              <Text style={styles.acceptText}>Accept</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.declineBtn} onPress={() => respond(false)} activeOpacity={0.85}>
              <Ionicons name="close" size={15} color={colors.danger} />
            </TouchableOpacity>
          </View>
        ) : null}

        {convo.status === 'declined' ? (
          <View style={styles.eventBar}>
            <Ionicons name="lock-closed-outline" size={13} color={colors.muted} />
            <Text style={{ color: colors.muted, fontWeight: '600', fontSize: 12, marginLeft: 6, flex: 1 }}>
              {convo.requestedBy === user.uid
                ? `${otherName} declined your request. Open the event and tap Message to ask again.`
                : 'You declined this request.'}
            </Text>
          </View>
        ) : null}

        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ padding: 14, flexGrow: 1 }}
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
          renderItem={({ item, index }) => {
            const mine = item.senderId === user.uid;
            const prev = messages[index - 1];
            const showDate = !prev || formatDate(prev.createdAt) !== formatDate(item.createdAt);
            return (
              <View>
                {showDate ? <Text style={styles.dateLabel}>{formatDate(item.createdAt)}</Text> : null}
                <View style={[styles.msgRow, mine ? { justifyContent: 'flex-end' } : null]}>
                  <View style={[styles.bubble, mine ? styles.mine : styles.theirs]}>
                    <Text style={{ color: mine ? '#fff' : colors.text, fontSize: 14, lineHeight: 20, fontStyle: item.locked ? 'italic' : 'normal' }}>
                      {item.locked ? 'This message cannot be read on this device.' : item.text}
                    </Text>
                    <Text style={{ color: mine ? '#DDD6FE' : colors.muted, fontSize: 10, marginTop: 4, alignSelf: 'flex-end' }}>
                      {formatTime(item.createdAt)}
                    </Text>
                  </View>
                </View>
              </View>
            );
          }}
          ListEmptyComponent={
            <EmptyState
              icon="chatbubble-ellipses-outline"
              title="No messages yet"
              message={
                canSend
                  ? `Send ${otherName.split(' ')[0]} a message about this event.`
                  : isReceiver
                    ? 'Accept the request to start chatting.'
                    : 'You cannot send messages in this chat.'
              }
            />
          }
        />

        {canSend ? (
          <View style={styles.inputBar}>
            <TextInput
              style={styles.input}
              value={text}
              onChangeText={setText}
              placeholder="Type a message..."
              placeholderTextColor={colors.muted}
              maxLength={MAX_MESSAGE_LENGTH}
              multiline
            />
            <TouchableOpacity
              style={[styles.sendBtn, (!text.trim() || sending) && { opacity: 0.5 }]}
              onPress={handleSend}
              disabled={!text.trim() || sending}
            >
              <Ionicons name="send" size={18} color="#fff" />
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.lockedBar}>
            <Ionicons name="time-outline" size={15} color={colors.muted} />
            <Text style={{ color: colors.muted, fontSize: 12, marginLeft: 6 }}>
              {isReceiver ? 'Accept the request to reply.' : 'Waiting for the other person to accept.'}
            </Text>
          </View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Header({ otherName, otherPhoto, onBack, styles, colors, subtitle = 'Direct message' }) {
  return (
    <View style={styles.header}>
      <Pressable onPress={onBack} hitSlop={10} style={{ padding: 4 }}>
        <Ionicons name="arrow-back" size={22} color={colors.text} />
      </Pressable>
      <Avatar name={otherName} uri={otherPhoto} size={38} />
      <View style={{ marginLeft: 10, flex: 1 }}>
        <Text style={styles.headerName} numberOfLines={1}>{otherName}</Text>
        <Text style={styles.headerSub} numberOfLines={1}>{subtitle}</Text>
      </View>
    </View>
  );
}

const createStyles = (colors) =>
  StyleSheet.create({
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 14,
      paddingVertical: 10,
      backgroundColor: colors.card,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    headerName: { fontSize: 16, fontWeight: '800', color: colors.text },
    headerSub: { fontSize: 11, color: colors.muted },
    eventBar: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 14,
      paddingVertical: 8,
      backgroundColor: colors.soft,
    },
    requestBar: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 14,
      paddingVertical: 10,
      backgroundColor: colors.card,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    acceptBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.success,
      paddingHorizontal: 10,
      paddingVertical: 7,
      borderRadius: radius.pill,
      marginLeft: 6,
    },
    acceptText: { color: '#fff', fontWeight: '700', fontSize: 12, marginLeft: 3 },
    declineBtn: {
      borderWidth: 1,
      borderColor: colors.danger,
      paddingHorizontal: 9,
      paddingVertical: 6,
      borderRadius: radius.pill,
      marginLeft: 6,
    },
    dateLabel: {
      alignSelf: 'center',
      fontSize: 11,
      color: colors.muted,
      backgroundColor: colors.card,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 999,
      marginVertical: 10,
      overflow: 'hidden',
    },
    msgRow: { flexDirection: 'row', marginBottom: 8 },
    bubble: { maxWidth: '78%', paddingHorizontal: 14, paddingVertical: 9, borderRadius: 18 },
    mine: { backgroundColor: '#7C3AED', borderBottomRightRadius: 4 },
    theirs: { backgroundColor: colors.card, borderBottomLeftRadius: 4, borderWidth: 1, borderColor: colors.border },
    inputBar: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      padding: 10,
      backgroundColor: colors.card,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    input: {
      flex: 1,
      maxHeight: 110,
      backgroundColor: colors.bg,
      borderRadius: radius.lg,
      paddingHorizontal: 14,
      paddingVertical: 10,
      fontSize: 14,
      color: colors.text,
    },
    sendBtn: {
      width: 42,
      height: 42,
      borderRadius: 21,
      backgroundColor: '#7C3AED',
      alignItems: 'center',
      justifyContent: 'center',
      marginLeft: 8,
    },
    lockedBar: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: 14,
      backgroundColor: colors.card,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
  });
