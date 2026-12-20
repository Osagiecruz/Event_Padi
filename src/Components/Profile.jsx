import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { MapPin, Pencil, LogOut, Ticket, Heart, Users, ShieldCheck, LayoutDashboard, BadgeCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  subscribeEvents, subscribeGroups, toggleListField, EVENT_STATUS_LABEL, ORGANIZER_STATUS_LABEL,
} from '../lib/api';
import { Avatar, Field, Notice } from './ui';
import EventCard from './EventCard';

export default function Profile() {
  const navigate = useNavigate();
  const { user, profile, displayName, saveProfile, signOut } = useAuth();
  const [events, setEvents] = useState([]);
  const [groups, setGroups] = useState([]);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ displayName: '', city: '', bio: '' });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState({ type: 'success', message: '' });

  useEffect(() => subscribeEvents(setEvents, undefined, user?.uid), [user?.uid]);
  useEffect(() => subscribeGroups(setGroups), []);

  const saved = profile?.favoriteEventIds || [];
  const going = profile?.rsvpEventIds || [];
  const joined = profile?.joinedGroupIds || [];

  const savedEvents = useMemo(() => events.filter((e) => saved.includes(e.id)), [events, saved]);
  const goingEvents = useMemo(() => events.filter((e) => going.includes(e.id)), [events, going]);
  const hostedEvents = useMemo(() => events.filter((e) => e.createdBy && e.createdBy === user?.uid), [events, user]);
  const myGroups = useMemo(() => groups.filter((g) => joined.includes(g.id)), [groups, joined]);

  const startEdit = () => {
    setForm({
      displayName: profile?.displayName || displayName || '',
      city: profile?.city || '',
      bio: profile?.bio || '',
    });
    setNotice({ type: 'success', message: '' });
    setEditing(true);
  };

  const submitEdit = async (e) => {
    e.preventDefault();
    if (!form.displayName.trim()) {
      return setNotice({ type: 'error', message: 'Name cannot be empty.' });
    }
    setBusy(true);
    try {
      await saveProfile({
        displayName: form.displayName.trim(),
        city: form.city.trim(),
        bio: form.bio.trim(),
      });
      setEditing(false);
      setNotice({ type: 'success', message: 'Profile updated.' });
    } catch {
      setNotice({ type: 'error', message: 'Could not save your profile. Please try again.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  const toggleFavorite = async (event) => {
    try {
      await toggleListField(user.uid, 'favoriteEventIds', event.id, !saved.includes(event.id));
    } catch {
      setNotice({ type: 'error', message: 'Could not update saved events.' });
    }
  };

  const renderEventGrid = (list, emptyText, ctaTo, showStatus = false) => {
    if (list.length === 0) {
      return (
        <div className="bg-white border border-gray-100 rounded-2xl p-6 text-sm text-gray-500">
          {emptyText}{' '}
          {ctaTo ? (
            <Link to={ctaTo} className="text-purple-600 font-semibold hover:text-purple-700">
              Browse events →
            </Link>
          ) : null}
        </div>
      );
    }
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {list.map((event) => (
          <div key={event.id} className="relative">
            {showStatus && event.status && event.status !== 'published' ? (
              <span className={`absolute -top-2 left-3 z-10 text-[11px] font-bold px-2 py-0.5 rounded-full ${
                event.status === 'rejected' ? 'bg-red-600 text-white' : 'bg-amber-500 text-white'
              }`}>
                {EVENT_STATUS_LABEL[event.status] || event.status}
              </span>
            ) : null}
            <EventCard
              event={event}
              isFavorite={saved.includes(event.id)}
              onToggleFavorite={saved.includes(event.id) ? toggleFavorite : undefined}
              onOpen={() => navigate(`/event-details/${event.id}`)}
            />
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 sm:p-8 mb-8">
        <div className="flex flex-col sm:flex-row sm:items-center gap-5">
          <Avatar name={displayName || 'U'} size="lg" />
          <div className="flex-1">
            <h1 className="text-2xl font-extrabold text-gray-900">{displayName || 'EventPadi user'}</h1>
            <p className="text-gray-500 text-sm mt-1">{user?.email}</p>
            {profile?.city ? (
              <p className="text-sm text-gray-600 flex items-center gap-1 mt-2">
                <MapPin className="w-3.5 h-3.5" /> {profile.city}
              </p>
            ) : null}
            {profile?.bio ? <p className="text-sm text-gray-700 mt-3 leading-relaxed">{profile.bio}</p> : null}
          </div>
          <div className="flex sm:flex-col gap-2">
            <button
              onClick={startEdit}
              className="inline-flex items-center justify-center gap-1.5 border border-purple-600 text-purple-700 hover:bg-purple-50 px-4 py-2 rounded-xl text-sm font-semibold"
            >
              <Pencil className="w-4 h-4" /> Edit profile
            </button>
            <button
              onClick={handleSignOut}
              className="inline-flex items-center justify-center gap-1.5 border border-gray-300 text-gray-700 hover:bg-gray-50 px-4 py-2 rounded-xl text-sm font-semibold"
            >
              <LogOut className="w-4 h-4" /> Sign out
            </button>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3 mt-6 max-w-md">
          <div className="bg-[#f8f7fc] rounded-xl p-3 text-center">
            <p className="text-2xl font-extrabold text-purple-700">{going.length}</p>
            <p className="text-xs text-gray-500 mt-1">Going</p>
          </div>
          <div className="bg-[#f8f7fc] rounded-xl p-3 text-center">
            <p className="text-2xl font-extrabold text-purple-700">{saved.length}</p>
            <p className="text-xs text-gray-500 mt-1">Saved</p>
          </div>
          <div className="bg-[#f8f7fc] rounded-xl p-3 text-center">
            <p className="text-2xl font-extrabold text-purple-700">{joined.length}</p>
            <p className="text-xs text-gray-500 mt-1">Groups</p>
          </div>
        </div>

        <div className="mt-5">
          <Notice type={notice.type} message={notice.message} onClose={() => setNotice({ type: 'success', message: '' })} />
        </div>

        {editing ? (
          <form onSubmit={submitEdit} className="border-t border-gray-100 pt-5 mt-2 grid sm:grid-cols-2 gap-4">
            <Field
              label="Display name"
              value={form.displayName}
              onChange={(e) => setForm((p) => ({ ...p, displayName: e.target.value }))}
            />
            <Field
              label="City"
              placeholder="e.g. Lagos"
              value={form.city}
              onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))}
            />
            <label className="block sm:col-span-2">
              <span className="block text-sm font-medium text-gray-700 mb-1.5">Bio</span>
              <textarea
                rows={3}
                value={form.bio}
                onChange={(e) => setForm((p) => ({ ...p, bio: e.target.value }))}
                placeholder="A little about you"
                className="w-full px-3.5 py-2.5 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500 resize-none"
              />
            </label>
            <div className="sm:col-span-2 flex gap-3">
              <button
                type="submit"
                disabled={busy}
                className="bg-purple-600 hover:bg-purple-700 disabled:bg-purple-300 text-white px-5 py-2.5 rounded-xl font-semibold text-sm"
              >
                {busy ? 'Saving...' : 'Save changes'}
              </button>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="border border-gray-300 text-gray-700 px-5 py-2.5 rounded-xl font-semibold text-sm"
              >
                Cancel
              </button>
            </div>
          </form>
        ) : null}
      </div>

      <section className="mb-8">
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="flex-1">
            <p className="text-xs font-bold uppercase tracking-wide text-gray-400">Account type</p>
            <p className="text-lg font-extrabold text-gray-900 mt-1 flex items-center gap-2">
              {profile?.role === 'admin' ? 'Admin' : profile?.role === 'organizer' ? 'Event organizer' : 'Event goer'}
              {profile?.role === 'organizer' && profile?.organizerStatus === 'verified' ? (
                <BadgeCheck className="w-5 h-5 text-emerald-600" />
              ) : null}
            </p>
            {profile?.role === 'organizer' ? (
              <p className="text-sm text-gray-500 mt-1">
                Verification status: {ORGANIZER_STATUS_LABEL[profile?.organizerStatus || 'unverified'] || profile?.organizerStatus}
              </p>
            ) : (
              <p className="text-sm text-gray-500 mt-1">Find events and reserve your spot. Only verified organizers can host events.</p>
            )}
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            {profile?.role === 'admin' ? (
              <Link to="/admin" className="inline-flex items-center justify-center gap-1.5 bg-purple-600 hover:bg-purple-700 text-white px-4 py-2.5 rounded-xl text-sm font-semibold">
                <ShieldCheck className="w-4 h-4" /> Admin review
              </Link>
            ) : null}
            {profile?.role === 'organizer' || profile?.role === 'admin' ? (
              <Link to="/organizer" className="inline-flex items-center justify-center gap-1.5 border border-purple-600 text-purple-700 hover:bg-purple-50 px-4 py-2.5 rounded-xl text-sm font-semibold">
                <LayoutDashboard className="w-4 h-4" /> Organizer dashboard
              </Link>
            ) : null}
            {profile?.role !== 'admin' ? (
              <Link to="/organizer-verify" className="inline-flex items-center justify-center gap-1.5 border border-gray-300 text-gray-700 hover:bg-gray-50 px-4 py-2.5 rounded-xl text-sm font-semibold">
                <ShieldCheck className="w-4 h-4" />
                {profile?.role === 'organizer' ? 'Verification' : 'Become an organizer'}
              </Link>
            ) : null}
          </div>
        </div>
      </section>

      <section className="mb-10">
        <h2 className="text-xl font-extrabold text-gray-900 flex items-center gap-2 mb-4">
          <Ticket className="w-5 h-5 text-purple-600" /> Going to
        </h2>
        {renderEventGrid(goingEvents, 'You have not reserved a spot for any event yet.', '/event-discovery')}
      </section>

      <section className="mb-10">
        <h2 className="text-xl font-extrabold text-gray-900 flex items-center gap-2 mb-4">
          <Heart className="w-5 h-5 text-pink-500" /> Saved events
        </h2>
        {renderEventGrid(savedEvents, 'Tap the heart on any event to save it here.', '/event-discovery')}
      </section>

      {hostedEvents.length > 0 ? (
        <section className="mb-10">
          <h2 className="text-xl font-extrabold text-gray-900 mb-4">Events you host</h2>
          {renderEventGrid(hostedEvents, '', undefined, true)}
        </section>
      ) : null}

      <section>
        <h2 className="text-xl font-extrabold text-gray-900 flex items-center gap-2 mb-4">
          <Users className="w-5 h-5 text-purple-600" /> My groups
        </h2>
        {myGroups.length === 0 ? (
          <div className="bg-white border border-gray-100 rounded-2xl p-6 text-sm text-gray-500">
            You have not joined any groups yet.{' '}
            <Link to="/community" className="text-purple-600 font-semibold hover:text-purple-700">
              Explore groups →
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {myGroups.map((group) => (
              <div key={group.id} className="bg-white border border-gray-100 rounded-2xl p-4 flex items-center gap-3">
                <span className="w-11 h-11 rounded-xl bg-purple-50 flex items-center justify-center text-xl">{group.emoji}</span>
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-gray-900 text-sm truncate">{group.name}</p>
                  <p className="text-xs text-gray-500 truncate">{group.subtitle}</p>
                </div>
                <button
                  onClick={() => toggleListField(user.uid, 'joinedGroupIds', group.id, false)}
                  className="text-xs font-semibold text-red-600 hover:text-red-700 px-2 py-1"
                >
                  Leave
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
