import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import { Search, Plus, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { subscribeEvents, toggleListField } from '../lib/api';
import { CATEGORIES, CITIES, WHEN_FILTERS, matchesWhen, sortByInterests } from '../lib/catalog';
import EventCard from './EventCard';
import { Chip, EmptyState, PageLoader } from './ui';

export default function EventDiscovery() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, profile } = useAuth();
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const paramCategory = searchParams.get('category');
  const paramCity = searchParams.get('city');
  const paramWhen = searchParams.get('when');
  const [search, setSearch] = useState(searchParams.get('q') || '');
  const [category, setCategory] = useState(CATEGORIES.some((c) => c.name === paramCategory) ? paramCategory : 'All');
  const [when, setWhen] = useState(WHEN_FILTERS.some((w) => w.key === paramWhen) ? paramWhen : 'any');
  const [city, setCity] = useState(CITIES.includes(paramCity) ? paramCity : 'All Cities');
  const [freeOnly, setFreeOnly] = useState(false);
  const [onlineOnly, setOnlineOnly] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => subscribeEvents((list) => {
    setEvents(list);
    setLoading(false);
  }), []);

  const favorites = profile?.favoriteEventIds || [];

  const interests = useMemo(() => profile?.interests || [], [profile?.interests]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = events.filter((event) => {
      if (category !== 'All' && event.category !== category) return false;
      if (!matchesWhen(event.dateISO, when)) return false;
      if (city !== 'All Cities') {
        if (city === 'Online' ? !event.isOnline : event.city !== city) return false;
      }
      if (freeOnly && Number(event.price) !== 0) return false;
      if (onlineOnly && !event.isOnline) return false;
      if (q) {
        const haystack = `${event.title} ${event.city} ${event.venue} ${event.category} ${event.description}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
    // Matching interests come first. Every other event stays in the list too.
    return sortByInterests(list, interests);
  }, [events, search, category, when, city, freeOnly, onlineOnly, interests]);

  const clearFilters = () => {
    setSearch('');
    setCategory('All');
    setWhen('any');
    setCity('All Cities');
    setFreeOnly(false);
    setOnlineOnly(false);
  };

  const toggleFavorite = async (event) => {
    try {
      await toggleListField(user.uid, 'favoriteEventIds', event.id, !favorites.includes(event.id));
    } catch {
      setNotice('Could not update saved events. Please try again.');
    }
  };

  const hasFilters = search || category !== 'All' || when !== 'any' || city !== 'All Cities' || freeOnly || onlineOnly;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-3xl font-extrabold text-gray-900">Discover events</h1>
          <p className="text-gray-500 mt-1 text-sm">Find events that match your passions and city.</p>
        </div>
        <Link
          to="/create-event"
          className="inline-flex items-center justify-center gap-1.5 bg-purple-600 hover:bg-purple-700 text-white px-4 py-2.5 rounded-xl font-semibold text-sm w-fit"
        >
          <Plus className="w-4 h-4" /> Host an event
        </Link>
      </div>

      {notice ? (
        <div className="mb-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl p-3 flex items-center justify-between">
          {notice}
          <button onClick={() => setNotice('')} aria-label="Dismiss"><X className="w-4 h-4" /></button>
        </div>
      ) : null}

      {/* Search and filters */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 sm:p-5 mb-6">
        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 w-5 h-5" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by event name, city or topic..."
            className="w-full pl-11 pr-4 py-3 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500"
          />
        </div>

        <div className="mt-4">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Category</p>
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((c) => (
              <Chip key={c.name} active={category === c.name} onClick={() => setCategory(c.name)}>
                {c.name}
              </Chip>
            ))}
          </div>
        </div>

        <div className="mt-4">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">When</p>
          <div className="flex flex-wrap gap-2">
            {WHEN_FILTERS.map((w) => (
              <Chip key={w.key} active={when === w.key} onClick={() => setWhen(w.key)}>
                {w.label}
              </Chip>
            ))}
          </div>
        </div>

        <div className="mt-4 grid sm:grid-cols-3 gap-3">
          <select
            value={city}
            onChange={(e) => setCity(e.target.value)}
            className="px-3.5 py-2.5 border border-gray-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-purple-500"
            aria-label="City"
          >
            {CITIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <label className="flex items-center gap-2 px-3.5 py-2.5 border border-gray-200 rounded-xl text-sm text-gray-700 cursor-pointer">
            <input type="checkbox" checked={freeOnly} onChange={(e) => setFreeOnly(e.target.checked)} className="accent-purple-600" />
            Free events only
          </label>
          <label className="flex items-center gap-2 px-3.5 py-2.5 border border-gray-200 rounded-xl text-sm text-gray-700 cursor-pointer">
            <input type="checkbox" checked={onlineOnly} onChange={(e) => setOnlineOnly(e.target.checked)} className="accent-purple-600" />
            Online events only
          </label>
        </div>
      </div>

      <div className="flex items-center justify-between mb-4">
        <p className="text-sm text-gray-600">
          <span className="font-bold text-gray-900">{filtered.length}</span> event{filtered.length === 1 ? '' : 's'} found
        </p>
        {hasFilters ? (
          <button onClick={clearFilters} className="text-sm font-semibold text-purple-600 hover:text-purple-700">
            Clear filters
          </button>
        ) : null}
      </div>

      {loading ? (
        <PageLoader label="Loading events..." />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No events match your filters"
          message="Try another category or city, or clear the filters."
          action={
            <button onClick={clearFilters} className="px-4 py-2 rounded-xl bg-purple-600 text-white text-sm font-semibold">
              Clear filters
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((event) => (
            <div key={event.id} className="relative">
              <EventCard
                event={event}
                isFavorite={favorites.includes(event.id)}
                onToggleFavorite={toggleFavorite}
                onOpen={() => navigate(`/event-details/${event.id}`)}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
