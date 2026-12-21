import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search, Users, Heart, ArrowRight, CalendarDays, MapPin } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { subscribeEvents, toggleListField, eventLocation } from '../lib/api';
import { coverFor } from '../lib/catalog';
import EventCard from './EventCard';
import MediaCarousel from './MediaCarousel';
import { PageLoader } from './ui';

const STEPS = [
  {
    icon: Search,
    title: 'Discover events',
    description: 'Find concerts, workshops, meetups and food fairs happening near you or online.',
  },
  {
    icon: Users,
    title: 'Connect with others',
    description: 'Join community groups and chat with people who share your interests.',
  },
  {
    icon: Heart,
    title: 'Experience together',
    description: 'Save events, reserve your spot and make every week unforgettable.',
  },
];

export default function Home() {
  const navigate = useNavigate();
  const { user, profile, displayName } = useAuth();
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => subscribeEvents((list) => {
    setEvents(list);
    setLoading(false);
  }), []);

  const favorites = profile?.favoriteEventIds || [];
  const featured = events.slice(0, 3);
  const cities = new Set(events.map((e) => e.city).filter(Boolean));
  const heroSlides = events
    .filter((e) => e.coverImage || (e.media && e.media.length))
    .slice(0, 4)
    .map((e) => {
      const media = (e.media || []).filter((m) => m && (m.url || m.uri));
      const first = media[0] || { type: 'image', url: e.coverImage || coverFor(e.category) };
      return {
        ...first,
        id: e.id,
        eventId: e.id,
        badge: e.category,
        title: e.title,
        subtitle: eventLocation(e),
      };
    });

  const requireAuth = (path) => {
    if (user) navigate(path);
    else navigate('/login', { state: { redirectTo: path } });
  };

  const toggleFavorite = async (event) => {
    if (!user) {
      requireAuth(`/event-details/${event.id}`);
      return;
    }
    try {
      await toggleListField(user.uid, 'favoriteEventIds', event.id, !favorites.includes(event.id));
    } catch {
      // The button state stays unchanged if the update fails.
    }
  };

  return (
    <div>
      {/* Hero */}
      <section className="bg-gradient-to-br from-purple-50 via-white to-pink-50">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-16 md:py-24 text-center">
          <span className="inline-flex items-center gap-2 bg-white border border-purple-100 text-purple-700 text-xs font-semibold px-3 py-1.5 rounded-full shadow-sm">
            <CalendarDays className="w-3.5 h-3.5" />
            {user ? `Welcome back, ${(displayName || 'friend').split(' ')[0]}` : 'Your event journey starts here'}
          </span>
          <h1 className="text-4xl md:text-6xl font-extrabold text-gray-900 mt-6 leading-tight">
            Connect, explore, experience.
          </h1>
          <p className="text-lg md:text-xl text-gray-600 mt-5 max-w-2xl mx-auto">
            Find community-curated events, meet people who love what you love, and make every week
            unforgettable.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
            <button
              onClick={() => requireAuth('/event-discovery')}
              className="bg-purple-600 hover:bg-purple-700 text-white px-7 py-3.5 rounded-xl text-base font-semibold shadow-lg shadow-purple-200 transition-colors inline-flex items-center justify-center gap-2"
            >
              Find your next event <ArrowRight className="w-4 h-4" />
            </button>
            <button
              onClick={() => requireAuth('/create-event')}
              className="bg-white hover:bg-gray-50 text-purple-700 border border-purple-200 px-7 py-3.5 rounded-xl text-base font-semibold transition-colors"
            >
              Host an event
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-2 mt-10 text-sm text-gray-500">
            <span className="flex items-center gap-1.5">
              <CalendarDays className="w-4 h-4 text-purple-500" /> {events.length} upcoming events
            </span>
            <span className="flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-purple-500" /> {cities.size} cities and online
            </span>
            <span className="flex items-center gap-1.5">
              <Users className="w-4 h-4 text-purple-500" /> Groups and real-time chats
            </span>
          </div>

          <div className="max-w-4xl mx-auto mt-12 text-left">
            <MediaCarousel
              slides={heroSlides}
              height={320}
              onPressSlide={(slide) => slide?.eventId && requireAuth(`/event-details/${slide.eventId}`)}
            />
          </div>
        </div>
      </section>

      {/* Featured events */}
      <section className="py-14 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-end justify-between mb-8">
            <div>
              <h2 className="text-2xl md:text-3xl font-extrabold text-gray-900">Featured upcoming events</h2>
              <p className="text-gray-500 mt-1 text-sm">Hand-picked events from the EventPadi community.</p>
            </div>
            <button
              onClick={() => requireAuth('/event-discovery')}
              className="hidden sm:inline-flex items-center gap-1 text-purple-600 hover:text-purple-700 font-semibold text-sm"
            >
              View all events <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {loading ? (
            <PageLoader label="Loading events..." />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {featured.map((event) => (
                <div key={event.id} className="relative">
                  <EventCard
                    event={event}
                    isFavorite={favorites.includes(event.id)}
                    onToggleFavorite={user ? toggleFavorite : undefined}
                    onOpen={() => requireAuth(`/event-details/${event.id}`)}
                  />
                </div>
              ))}
            </div>
          )}

          <div className="text-center mt-8 sm:hidden">
            <button
              onClick={() => requireAuth('/event-discovery')}
              className="text-purple-600 font-semibold inline-flex items-center gap-1"
            >
              View all events <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="py-14 bg-[#f8f7fc]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-2xl md:text-3xl font-extrabold text-center text-gray-900 mb-10">
            How EventPadi works
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {STEPS.map((step) => (
              <div key={step.title} className="bg-white rounded-2xl p-7 shadow-sm text-center border border-gray-100">
                <div className="w-14 h-14 bg-purple-50 rounded-2xl flex items-center justify-center mx-auto mb-4">
                  <step.icon className="w-7 h-7 text-purple-600" />
                </div>
                <h3 className="text-lg font-bold text-gray-900 mb-2">{step.title}</h3>
                <p className="text-gray-600 text-sm leading-relaxed">{step.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-16 bg-gradient-to-r from-purple-600 to-pink-600">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-3xl md:text-4xl font-extrabold text-white mb-4">
            Ready to elevate your event experience?
          </h2>
          <p className="text-purple-100 text-lg mb-8 max-w-2xl mx-auto">
            Join other event lovers, save your favourites and plan together. It takes less than a minute.
          </p>
          {user ? (
            <button
              onClick={() => navigate('/event-discovery')}
              className="bg-white text-purple-700 hover:bg-gray-50 px-8 py-3.5 rounded-xl text-base font-semibold shadow-lg transition-colors"
            >
              Explore events
            </button>
          ) : (
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <Link
                to="/signup"
                className="bg-white text-purple-700 hover:bg-gray-50 px-8 py-3.5 rounded-xl text-base font-semibold shadow-lg transition-colors"
              >
                Join EventPadi now
              </Link>
              <Link
                to="/login"
                className="border border-white/60 text-white hover:bg-white/10 px-8 py-3.5 rounded-xl text-base font-semibold transition-colors"
              >
                I already have an account
              </Link>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
