import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Send, MessageCircle, Check, X, Clock, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  subscribeUsers, subscribeConversations, subscribeConversation, subscribeMessages,
  sendMessage, respondToRequest,
} from '../lib/api';
import { formatTime, formatDate, timeAgo } from '../lib/format';
import { MAX_MESSAGE_LENGTH } from '../lib/chatCrypto';
import { auth } from '../lib/firebase';
import { Avatar, EmptyState, Notice } from './ui';

export default function ContactChat() {
  const { user, profile, displayName } = useAuth();
  const [searchParams] = useSearchParams();
  const initialCid = searchParams.get('cid');

  const [users, setUsers] = useState([]);
  const [conversations, setConversations] = useState([]);
  const [activeCid, setActiveCid] = useState(initialCid || '');
  const [activeConvo, setActiveConvo] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const endRef = useRef(null);

  useEffect(() => subscribeUsers(setUsers), []);
  useEffect(() => {
    if (!user) return undefined;
    return subscribeConversations(user.uid, setConversations);
  }, [user]);

  useEffect(() => {
    if (initialCid) setActiveCid(initialCid);
  }, [initialCid]);

  useEffect(() => {
    if (!activeCid) {
      setActiveConvo(null);
      return undefined;
    }
    return subscribeConversation(activeCid, setActiveConvo);
  }, [activeCid]);

  useEffect(() => {
    if (!activeCid || !activeConvo) {
      setMessages([]);
      return undefined;
    }
    return subscribeMessages(activeCid, setMessages);
  }, [activeCid, activeConvo?.status]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, activeCid]);

  const userMap = useMemo(() => {
    const map = {};
    users.forEach((u) => {
      map[u.uid] = u;
    });
    return map;
  }, [users]);

  const incoming = conversations.filter((c) => c.status === 'pending' && c.requestedBy !== user?.uid);
  const outgoing = conversations.filter((c) => c.status === 'pending' && c.requestedBy === user?.uid);
  const accepted = conversations.filter((c) => c.status === 'accepted');
  const declined = conversations.filter((c) => c.status === 'declined');

  const otherOf = (c) => c.participants.find((p) => p !== user.uid);
  const nameOf = (uid) => userMap[uid]?.displayName || userMap[uid]?.email || 'EventPadi user';
  const photoOf = (uid) => userMap[uid]?.photoURL || '';

  const activeOtherUid = activeConvo ? otherOf(activeConvo) : null;
  const activeName = activeOtherUid ? nameOf(activeOtherUid) : 'EventPadi user';
  const isReceiver = activeConvo && activeConvo.status === 'pending' && activeConvo.requestedBy !== user.uid;
  const canSend = activeConvo && (activeConvo.status === 'accepted' || (activeConvo.status === 'pending' && activeConvo.requestedBy === user.uid));

  const handleSend = async (e) => {
    e.preventDefault();
    const value = text.trim();
    if (!value || !activeCid || sending || !canSend) return;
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
      await sendMessage(activeCid, user.uid, value, {
        pushToken,
        apiBase: import.meta.env.VITE_API_BASE_URL || '',
      });
    } catch (err) {
      setError(
        err?.code === 'chat/no-key' || err?.code === 'chat/too-long' || err?.code === 'chat/not-found'
          ? err.message
          : 'Message not sent. Check your connection and try again.'
      );
      setText(value);
    } finally {
      setSending(false);
    }
  };

  const respond = async (cid, accept) => {
    setError('');
    try {
      await respondToRequest(cid, accept, { uid: user?.uid, name: displayName, photo: profile?.photoURL || user?.photoURL || '' });
      if (accept) setActiveCid(cid);
    } catch {
      setError('Could not answer the request. Please try again.');
    }
  };

  const Row = ({ convo, onOpen }) => {
    const other = otherOf(convo);
    const name = nameOf(other);
    const active = convo.id === activeCid;
    return (
      <button
        onClick={onOpen}
        className={`w-full text-left flex items-center gap-3 px-4 py-3 border-b border-gray-50 transition-colors ${
          active ? 'bg-purple-50 border-r-2 border-r-purple-600' : 'hover:bg-gray-50'
        }`}
      >
        <Avatar name={name} src={photoOf(other)} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-gray-900 truncate">{name}</span>
            <span className="text-[11px] text-gray-400 flex-shrink-0">{timeAgo(convo.updatedAt)}</span>
          </div>
          {convo.eventTitle ? (
            <p className="text-[11px] text-purple-600 font-medium truncate">{convo.eventTitle}</p>
          ) : null}
          <p className="text-xs text-gray-500 truncate">
            {convo.lastMessage
              ? `${convo.lastSenderId === user.uid ? 'You: ' : ''}${convo.lastMessage}`
              : 'No messages yet'}
          </p>
        </div>
      </button>
    );
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-5">
        <h1 className="text-3xl font-extrabold text-gray-900">Chats</h1>
        <p className="text-gray-500 mt-1 text-sm flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-purple-600" />
          You can chat with people who are going to the same event as you. Requests need your approval. Messages are end-to-end encrypted, so only you and the other person can read them.
        </p>
      </div>

      {incoming.length > 0 ? (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 sm:p-5 mb-5">
          <h2 className="text-sm font-bold text-gray-900 mb-1">Message requests ({incoming.length})</h2>
          <p className="text-xs text-gray-500 mb-3">Accept to allow this person to message you about the event.</p>
          <div className="divide-y divide-gray-100">
            {incoming.map((c) => {
              const other = otherOf(c);
              return (
                <div key={c.id} className="flex flex-col sm:flex-row sm:items-center gap-3 py-3">
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <Avatar name={nameOf(other)} src={photoOf(other)} />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-gray-900 truncate">{nameOf(other)}</p>
                      <p className="text-xs text-gray-500 truncate">{c.eventTitle || 'Same event'}</p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setActiveCid(c.id)}
                      className="px-3 py-1.5 rounded-xl border border-gray-300 text-gray-700 text-xs font-semibold hover:bg-gray-50"
                    >
                      View
                    </button>
                    <button
                      onClick={() => respond(c.id, true)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                    >
                      <Check className="w-3.5 h-3.5" /> Accept
                    </button>
                    <button
                      onClick={() => respond(c.id, false)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-red-300 text-red-600 hover:bg-red-50 text-xs font-semibold"
                    >
                      <X className="w-3.5 h-3.5" /> Decline
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden grid md:grid-cols-[320px_1fr] min-h-[520px]">
        {/* List */}
        <aside className="border-b md:border-b-0 md:border-r border-gray-100 flex flex-col max-h-[360px] md:max-h-[660px]">
          <div className="flex-1 overflow-y-auto">
            {accepted.length === 0 && incoming.length === 0 && outgoing.length === 0 && declined.length === 0 ? (
              <div className="p-6 text-center text-sm text-gray-500">
                No chats yet. Open an event you are going to, find the Attendees section, and tap Message on a person.
                <Link to="/event-discovery" className="block mt-3 text-purple-600 font-semibold">Browse events →</Link>
              </div>
            ) : null}

            {accepted.length > 0 ? (
              <>
                <p className="px-4 pt-4 pb-2 text-[11px] font-bold uppercase tracking-wide text-gray-400">Chats</p>
                {accepted.map((c) => (
                  <Row key={c.id} convo={c} onOpen={() => setActiveCid(c.id)} />
                ))}
              </>
            ) : null}

            {outgoing.length > 0 ? (
              <>
                <p className="px-4 pt-4 pb-2 text-[11px] font-bold uppercase tracking-wide text-gray-400">Waiting for a reply</p>
                {outgoing.map((c) => (
                  <Row key={c.id} convo={c} onOpen={() => setActiveCid(c.id)} />
                ))}
              </>
            ) : null}

            {declined.length > 0 ? (
              <>
                <p className="px-4 pt-4 pb-2 text-[11px] font-bold uppercase tracking-wide text-gray-400">Declined</p>
                {declined.map((c) => (
                  <Row key={c.id} convo={c} onOpen={() => setActiveCid(c.id)} />
                ))}
              </>
            ) : null}
          </div>
        </aside>

        {/* Chat pane */}
        <section className="flex flex-col min-h-[420px] max-h-[660px]">
          {!activeCid ? (
            <div className="flex-1 flex items-center justify-center p-8">
              <EmptyState
                icon={MessageCircle}
                title="Select a chat"
                message="Pick a conversation on the left. You can start a new one from any event you are going to."
              />
            </div>
          ) : !activeConvo ? (
            <div className="flex-1 flex items-center justify-center p-8 text-sm text-gray-500">Opening chat...</div>
          ) : (
            <>
              <div className="flex items-center gap-3 px-5 py-3 border-b border-gray-100">
                <Avatar name={activeName} src={photoOf(activeOtherUid)} />
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-gray-900 text-sm truncate">{activeName}</p>
                  <p className="text-xs text-gray-500 truncate flex items-center gap-1">
                    {activeConvo.eventTitle ? (
                      <>
                        <MessageCircle className="w-3 h-3" /> {activeConvo.eventTitle}
                      </>
                    ) : 'Direct message'}
                  </p>
                </div>
                {isReceiver ? (
                  <div className="flex gap-2">
                    <button
                      onClick={() => respond(activeCid, true)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                    >
                      <Check className="w-3.5 h-3.5" /> Accept
                    </button>
                    <button
                      onClick={() => respond(activeCid, false)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-red-300 text-red-600 hover:bg-red-50 text-xs font-semibold"
                    >
                      <X className="w-3.5 h-3.5" /> Decline
                    </button>
                  </div>
                ) : null}
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-3 bg-[#faf9fd]">
                {error ? <Notice type="error" message={error} onClose={() => setError('')} /> : null}
                <div className="flex items-center justify-center gap-1.5 text-[11px] text-gray-500">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> Messages are end-to-end encrypted
                </div>
                {isReceiver ? (
                  <div className="rounded-xl bg-purple-50 border border-purple-100 p-3 text-xs text-gray-600">
                    {activeName} asked to message you about {activeConvo.eventTitle || 'the same event'}. Accept to reply. Decline to block this request.
                  </div>
                ) : null}
                {activeConvo.status === 'declined' && activeConvo.requestedBy === user.uid ? (
                  <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
                    {activeName} declined your request. Open the event and tap Message to ask again.
                  </div>
                ) : null}
                {activeConvo.status === 'declined' && activeConvo.requestedBy !== user.uid ? (
                  <div className="rounded-xl bg-gray-100 p-3 text-xs text-gray-600">You declined this request.</div>
                ) : null}
                {messages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center text-gray-500 py-10">
                    <MessageCircle className="w-8 h-8 text-purple-400 mb-2" />
                    <p className="text-sm font-medium text-gray-700">
                      {activeConvo.status === 'pending' ? 'No messages yet' : `Say hello to ${activeName.split(' ')[0]}`}
                    </p>
                    <p className="text-xs mt-1">
                      {canSend ? 'Send a message about the event.' : 'You can reply once the request is accepted.'}
                    </p>
                  </div>
                ) : (
                  messages.map((msg, index) => {
                    const mine = msg.senderId === user.uid;
                    const prev = messages[index - 1];
                    const dayLabel = formatDate(msg.createdAt);
                    const showDate = !prev || formatDate(prev.createdAt) !== dayLabel;
                    return (
                      <div key={msg.id}>
                        {showDate ? (
                          <div className="flex justify-center my-2">
                            <span className="text-[11px] text-gray-500 bg-gray-100 px-3 py-1 rounded-full">{dayLabel}</span>
                          </div>
                        ) : null}
                        <div className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                          <div
                            className={`max-w-[78%] px-4 py-2.5 rounded-2xl ${
                              mine ? 'bg-purple-600 text-white rounded-br-md' : 'bg-white border border-gray-200 text-gray-900 rounded-bl-md'
                            }`}
                          >
                            <p className={`text-sm whitespace-pre-wrap break-words ${msg.locked ? 'italic opacity-80' : ''}`}>
                              {msg.locked ? 'This message cannot be read on this device.' : msg.text}
                            </p>
                            <p className={`text-[10px] mt-1 text-right ${mine ? 'text-purple-200' : 'text-gray-400'}`}>
                              {formatTime(msg.createdAt)}
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={endRef} />
              </div>

              {canSend ? (
                <form onSubmit={handleSend} className="flex items-center gap-2 p-3 border-t border-gray-100">
                  <input
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder="Type a message..."
                    maxLength={MAX_MESSAGE_LENGTH}
                    className="flex-1 px-4 py-2.5 border border-gray-300 rounded-full text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                  <button
                    type="submit"
                    disabled={!text.trim() || sending}
                    className="w-10 h-10 rounded-full bg-purple-600 hover:bg-purple-700 disabled:bg-purple-300 text-white flex items-center justify-center flex-shrink-0"
                    aria-label="Send message"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              ) : (
                <div className="flex items-center gap-2 p-4 border-t border-gray-100 text-xs text-gray-500">
                  <Clock className="w-4 h-4" />
                  {isReceiver ? 'Accept the request to reply.' : 'Waiting for the other person to accept.'}
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
