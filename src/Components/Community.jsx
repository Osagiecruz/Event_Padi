import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Search, Users, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { subscribeGroups, createGroup, toggleListField } from '../lib/api';
import { CATEGORIES } from '../lib/catalog';
import { CATEGORY_COLORS } from '../theme';
import { Chip, EmptyState, Field, Modal, Notice, PageLoader } from './ui';

const EMOJIS = ['👥', '🎉', '🚀', '🎨', '🎧', '⚽', '📚', '🍲', '💡', '🥾'];
const GROUP_CATEGORIES = CATEGORIES.filter((c) => c.name !== 'All');

export default function Community() {
  const { user, profile, displayName } = useAuth();
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({ name: '', subtitle: '', description: '', category: 'Community', emoji: '👥' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => subscribeGroups((list) => {
    setGroups(list);
    setLoading(false);
  }), []);

  const joined = profile?.joinedGroupIds || [];

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return groups;
    return groups.filter((g) =>
      `${g.name} ${g.subtitle} ${g.description} ${g.category}`.toLowerCase().includes(q)
    );
  }, [groups, search]);

  const toggleJoin = async (group) => {
    const isJoined = joined.includes(group.id);
    setNotice('');
    try {
      await toggleListField(user.uid, 'joinedGroupIds', group.id, !isJoined);
      setNotice(isJoined ? `You left ${group.name}.` : `You joined ${group.name}.`);
    } catch {
      setNotice('Could not update the group. Please try again.');
    }
  };

  const submitGroup = async (e) => {
    e.preventDefault();
    setError('');
    if (!form.name.trim()) return setError('Give your group a name.');
    if (!form.description.trim()) return setError('Add a short description so people know what it is about.');
    setBusy(true);
    try {
      const id = await createGroup(user.uid, displayName || user.email || 'EventPadi user', {
        ...form,
        name: form.name.trim(),
        subtitle: form.subtitle.trim() || 'New community group',
        description: form.description.trim(),
      });
      await toggleListField(user.uid, 'joinedGroupIds', id, true);
      setCreateOpen(false);
      setForm({ name: '', subtitle: '', description: '', category: 'Community', emoji: '👥' });
      setNotice('Group created. You are now a member.');
    } catch {
      setError('Could not create the group. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-3xl font-extrabold text-gray-900">Community</h1>
          <p className="text-gray-500 mt-1 text-sm">Find your people, share the experience.</p>
        </div>
        <button
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center justify-center gap-1.5 bg-purple-600 hover:bg-purple-700 text-white px-4 py-2.5 rounded-xl font-semibold text-sm w-fit"
        >
          <Plus className="w-4 h-4" /> Create a group
        </button>
      </div>

      {notice ? (
        <div className="mb-4 text-sm text-purple-800 bg-purple-50 border border-purple-200 rounded-xl p-3 flex items-center justify-between">
          {notice}
          <button onClick={() => setNotice('')} aria-label="Dismiss"><X className="w-4 h-4" /></button>
        </div>
      ) : null}

      <div className="relative mb-6 max-w-lg">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search groups..."
          className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-purple-500"
        />
      </div>

      {loading ? (
        <PageLoader label="Loading groups..." />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon="👥"
          title="No groups found"
          message="Try another search or create a group for your people."
          action={
            <button onClick={() => setCreateOpen(true)} className="px-4 py-2 rounded-xl bg-purple-600 text-white text-sm font-semibold">
              Create a group
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((group) => {
            const isJoined = joined.includes(group.id);
            const color = CATEGORY_COLORS[group.category] || '#7C3AED';
            return (
              <div key={group.id} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 flex flex-col">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="w-12 h-12 rounded-2xl flex items-center justify-center text-2xl" style={{ backgroundColor: color + '18' }}>
                      {group.emoji}
                    </span>
                    <div>
                      <h3 className="font-bold text-gray-900 leading-snug">{group.name}</h3>
                      <p className="text-xs text-gray-500 mt-0.5">{group.subtitle}</p>
                    </div>
                  </div>
                  <button
                    onClick={() => toggleJoin(group)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors flex-shrink-0 ${
                      isJoined ? 'bg-purple-50 text-purple-700' : 'bg-purple-600 text-white hover:bg-purple-700'
                    }`}
                  >
                    {isJoined ? 'Joined' : 'Join'}
                  </button>
                </div>

                <p className="text-sm text-gray-600 leading-relaxed mt-4 line-clamp-2 flex-1">{group.description}</p>

                <div className="flex items-center justify-between mt-4 pt-3 border-t border-gray-50">
                  <span className="flex items-center gap-1.5 text-xs text-gray-500">
                    <Users className="w-3.5 h-3.5" />
                    {(group.memberCount + (isJoined && group.source !== 'custom' ? 1 : 0)).toLocaleString()} members
                  </span>
                  <button
                    onClick={() => setSelected(group)}
                    className="text-sm font-semibold text-purple-600 hover:text-purple-700"
                  >
                    View group
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Group detail modal */}
      <Modal open={!!selected} title={selected?.name || 'Group'} onClose={() => setSelected(null)}>
        {selected ? (
          <div>
            <div className="flex items-center gap-3 mb-4">
              <span className="w-14 h-14 rounded-2xl bg-purple-50 flex items-center justify-center text-3xl">{selected.emoji}</span>
              <div>
                <p className="font-bold text-gray-900">{selected.name}</p>
                <p className="text-sm text-gray-500">{selected.subtitle}</p>
              </div>
            </div>
            <p className="text-gray-700 text-sm leading-relaxed">{selected.description}</p>
            <h4 className="font-semibold text-gray-900 text-sm mt-5 mb-2">Group rules</h4>
            <ul className="space-y-1 text-sm text-gray-600">
              {(selected.rules || []).map((rule) => (
                <li key={rule}>• {rule}</li>
              ))}
            </ul>
            <button
              onClick={() => toggleJoin(selected)}
              className={`mt-6 w-full py-2.5 rounded-xl font-semibold text-sm ${
                joined.includes(selected.id)
                  ? 'border border-purple-600 text-purple-700 bg-white'
                  : 'bg-purple-600 text-white'
              }`}
            >
              {joined.includes(selected.id) ? 'Leave group' : 'Join group'}
            </button>
          </div>
        ) : null}
      </Modal>

      {/* Create group modal */}
      <Modal open={createOpen} title="Create a group" onClose={() => setCreateOpen(false)}>
        <form onSubmit={submitGroup} className="space-y-4">
          <Notice type="error" message={error} onClose={() => setError('')} />
          <Field
            label="Group name"
            placeholder="e.g. Lagos Photographers"
            value={form.name}
            onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
          />
          <Field
            label="Short tagline"
            placeholder="What is this group about?"
            value={form.subtitle}
            onChange={(e) => setForm((p) => ({ ...p, subtitle: e.target.value }))}
          />
          <label className="block">
            <span className="block text-sm font-medium text-gray-700 mb-1.5">Description</span>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="Tell people what to expect"
              className="w-full px-3.5 py-2.5 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500 resize-none"
            />
          </label>
          <div>
            <p className="text-sm font-medium text-gray-700 mb-2">Category</p>
            <div className="flex flex-wrap gap-2">
              {GROUP_CATEGORIES.map((c) => (
                <Chip key={c.name} type="button" active={form.category === c.name} onClick={() => setForm((p) => ({ ...p, category: c.name }))}>
                  {c.name}
                </Chip>
              ))}
            </div>
          </div>
          <div>
            <p className="text-sm font-medium text-gray-700 mb-2">Group icon</p>
            <div className="flex flex-wrap gap-2">
              {EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => setForm((p) => ({ ...p, emoji }))}
                  className={`w-11 h-11 rounded-xl border text-xl ${
                    form.emoji === emoji ? 'border-purple-600 bg-purple-50' : 'border-gray-200 bg-white hover:border-purple-300'
                  }`}
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>
          <button
            type="submit"
            disabled={busy}
            className="w-full bg-purple-600 hover:bg-purple-700 disabled:bg-purple-300 text-white py-2.5 rounded-xl font-semibold"
          >
            {busy ? 'Creating...' : 'Create group'}
          </button>
        </form>
      </Modal>
    </div>
  );
}
