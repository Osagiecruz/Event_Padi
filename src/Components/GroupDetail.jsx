import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Send, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  subscribeGroups,
  subscribeGroupMembers,
  subscribeGroupMessages,
  sendGroupMessage,
  joinGroup,
  leaveGroup,
  ensureGroupMember,
} from '../lib/api';
import { coverFor } from '../lib/catalog';
import { Avatar, PageLoader } from './ui';

// One sentence: group page with real members and members-only chat.
export default function GroupDetail() {
  const { gid } = useParams();
  const { user, profile, displayName } = useAuth();
  const [groups, setGroups] = useState(null);
  const [members, setMembers] = useState([]);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const syncedRef = useRef(false);
  const endRef = useRef(null);

  useEffect(() => subscribeGroups(setGroups), []);
  useEffect(() => {
    if (!gid) return undefined;
    return subscribeGroupMembers(gid, setMembers);
  }, [gid]);

  const group = useMemo(() => (groups || []).find((g) => g.id === gid), [groups, gid]);
  const joined = profile?.joinedGroupIds || [];
  const isMember = !!user && (joined.includes(gid) || members.some((m) => m.uid === user.uid));

  useEffect(() => {
    if (!gid || !user || !profile || !joined.includes(gid) || syncedRef.current) return;
    syncedRef.current = true;
    ensureGroupMember(gid, user.uid, {
      displayName: displayName || 'EventPadi user',
      photoURL: profile?.photoURL || '',
    }).catch(() => {});
  }, [gid, user, profile, joined, displayName]);

  useEffect(() => {
    if (!gid || !isMember) {
      setMessages([]);
      return undefined;
    }
    return subscribeGroupMessages(gid, setMessages);
  }, [gid, isMember]);

  useEffect(() => {
    if (isMember && messages.length) endRef.current?.scrollIntoView({ block: 'nearest' });
  }, [messages, isMember]);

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
    } catch {
      setError('Could not update your membership. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleSend = async (e) => {
    e.preventDefault();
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
    } catch {
      setError('Message not sent. Check your connection and try again.');
      setText(value);
    } finally {
      setSending(false);
    }
  };

  if (groups === null) return <PageLoader label="Loading group..." />;

  if (!group) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-10">
        <Link to="/community" className="text-sm font-semibold text-purple-600">← Back to community</Link>
        <p className="mt-4 text-gray-500">This group could not be found.</p>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6">
      <Link to="/community" className="inline-flex items-center gap-1.5 text-sm font-semibold text-purple-600 mb-4">
        <ArrowLeft className="w-4 h-4" /> Community
      </Link>

      <div className="relative rounded-3xl overflow-hidden h-52 bg-gray-100 mb-6">
        <img src={group.coverImage || coverFor(group.category)} alt={group.name} className="w-full h-full object-cover" />
        <div className="absolute inset-0 bg-[#0c0a1e]/40" />
        <div className="absolute left-5 right-5 bottom-5">
          <span className="inline-block bg-white/25 text-white text-[11px] font-bold px-2.5 py-1 rounded-full mb-1.5">
            {group.category}
          </span>
          <h1 className="text-white text-2xl sm:text-3xl font-extrabold leading-tight">{group.name}</h1>
          {group.subtitle ? <p className="text-white/90 text-sm mt-1">{group.subtitle}</p> : null}
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 p-5 sm:p-6 mb-6">
        <p className="text-sm font-bold text-purple-700 flex items-center gap-1.5 mb-2">
          <Users className="w-4 h-4" /> {members.length} {members.length === 1 ? 'member' : 'members'}
        </p>
        {group.description ? <p className="text-sm text-gray-700 leading-relaxed mb-4">{group.description}</p> : null}
        {error ? (
          <div className="mb-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">{error}</div>
        ) : null}
        <button
          type="button"
          onClick={toggleJoin}
          disabled={busy}
          className={`w-full sm:w-auto px-5 py-2.5 rounded-xl text-sm font-semibold disabled:opacity-60 ${
            isMember ? 'border border-purple-600 text-purple-700 bg-white' : 'bg-purple-600 text-white hover:bg-purple-700'
          }`}
        >
          {busy ? 'Please wait...' : isMember ? 'Leave group' : 'Join group'}
        </button>

        <h2 className="text-base font-extrabold text-gray-900 mt-6 mb-3">Members</h2>
        {members.length === 0 ? (
          <p className="text-sm text-gray-500">No members yet. Join and be the first person in this community.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {members.map((m) => (
              <span key={m.id} className="inline-flex items-center gap-2 bg-white border border-gray-200 rounded-full pl-1 pr-3 py-1 max-w-[190px]">
                <Avatar name={m.name || 'U'} src={m.photoURL} size="sm" />
                <span className="text-xs font-semibold text-gray-700 truncate">
                  {m.uid === user?.uid ? 'You' : m.name || 'EventPadi user'}
                </span>
              </span>
            ))}
          </div>
        )}

        {(group.rules || []).length ? (
          <>
            <h2 className="text-base font-extrabold text-gray-900 mt-6 mb-2">Group rules</h2>
            <ul className="space-y-1 text-sm text-gray-600">
              {group.rules.map((rule) => (
                <li key={rule}>• {rule}</li>
              ))}
            </ul>
          </>
        ) : null}
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100">
          <h2 className="text-base font-extrabold text-gray-900">Group chat</h2>
          <p className="text-xs text-gray-500 mt-0.5">Talk with the real members of this group.</p>
        </div>

        {!isMember ? (
          <p className="p-6 text-sm text-gray-500">Join this group to read the chat and talk with members.</p>
        ) : (
          <>
            <div className="p-4 space-y-3 max-h-[420px] overflow-y-auto bg-[#faf9fd]">
              {messages.length === 0 ? (
                <p className="text-sm text-gray-500 text-center py-6">No messages yet. Say hello to the group.</p>
              ) : (
                messages.map((item) => {
                  const mine = item.senderId === user?.uid;
                  return (
                    <div key={item.id} className={`flex items-end gap-2 ${mine ? 'flex-row-reverse' : ''}`}>
                      <Avatar name={item.senderName || 'U'} src={item.senderPhoto} size="sm" />
                      <div
                        className={`max-w-[78%] rounded-2xl px-3.5 py-2 ${
                          mine ? 'bg-purple-600 text-white rounded-br-md' : 'bg-white border border-gray-200 text-gray-800 rounded-bl-md'
                        }`}
                      >
                        {!mine ? <p className="text-[11px] font-bold text-purple-700 mb-0.5">{item.senderName || 'EventPadi user'}</p> : null}
                        <p className="text-sm leading-snug whitespace-pre-wrap break-words">{item.text}</p>
                        {item.createdAt ? (
                          <p className={`text-[10px] mt-1 text-right ${mine ? 'text-white/75' : 'text-gray-400'}`}>
                            {new Date(item.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </p>
                        ) : null}
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={endRef} />
            </div>
            <form onSubmit={handleSend} className="flex items-end gap-2 p-3 border-t border-gray-100">
              <textarea
                rows={1}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) handleSend(e);
                }}
                placeholder="Message the group..."
                maxLength={2000}
                className="flex-1 resize-none max-h-28 px-4 py-2.5 border border-gray-300 rounded-2xl text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
              <button
                type="submit"
                disabled={!text.trim() || sending}
                aria-label="Send message"
                className="w-10 h-10 rounded-full bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white flex items-center justify-center flex-shrink-0"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
