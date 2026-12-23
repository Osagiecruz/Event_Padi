import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search, Users, Heart, ArrowRight, CalendarDays, MapPin, Sparkles, Ticket } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { subscribeEvents, toggleListField, eventLocation } from '../lib/api';
import { CATEGORIES, CITIES, coverFor, SEED_SLIDES, eventInterestScore, matchedInterestNames, sortByInterests } from '../lib/catalog';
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

const QUICK_WHEN = [
  { key: 'today', label: 'Today' },
  { key: 'weekend', label: 'This weekend' },
  { key: 'week', label: 'This week' },
];

export default function Home() {
  const navigate = useNavigate();
  const { user, profile, displayName } = useAuth();
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [heroIndex, setHeroIndex] = useState(0);

  useEffect(() => subscribeEvents((list) => {
    setEvents(list);
    setLoading(false);
  }), []);

  const favorites = profile?.favoriteEventIds || [];
  const interests = useMemo(() => profile?.interests || [], [profile?.interests]);
  const cities = useMemo(
    () => Array.from(new Set(events.map((e) => e.city).filter(Boolean))),
    [events]
  );

  // Events that match the interests picked at sign-up come first.
  const ranked = useMemo(() => sortByInterests(events, interests), [events, interests]);
  const matchedCount = useMemo(
    () => (interests.length ? ranked.filter((e) => eventInterestScore(e, interests) > 0).length : 0),
    [ranked, interests]
  );
  const personalized = interests.length > 0 && matchedCount > 0;
  const featured = useMemo(
    () => (personalized ? ranked.slice(0, 8) : events.slice(0, 4)),
    [personalized, ranked, events]
  );
  const matchText = (event) => {
    const names = matchedInterestNames(event, interests);
    return names.length ? `For you · ${names[0]}` : '';
  };

  // Top photo carousel: photos from events, in their own box.
  const heroPhotos = useMemo(() => {
    const slides = [];
    ranked.forEach((e) => {
      const images = (e.media || []).filter((m) => m && m.type === 'image' && (m.url || m.uri));
      const urls = images.length
        ? images.map((m) => m.url || m.uri)
        : [e.coverImage || coverFor(e.category)];
      urls.forEach((url) => {
        if (slides.length >= 5 || !url) return;
        if (slides.some((s) => s.url === url)) return;
        slides.push({
          id: `${e.id}-photo-${slides.length}`,
          type: 'image',
          url,
          eventId: e.id,
          badge: e.category,
          title: e.title,
          subtitle: eventLocation(e),
        });
      });
    });
    if (slides.length) return slides;
    return SEED_SLIDES.filter((s) => s.type === 'image');
  }, [ranked]);

  // The hero background rotates slowly through event photos.
  useEffect(() => {
    if (heroPhotos.length < 2) return undefined;
    const timer = setInterval(() => setHeroIndex((i) => (i + 1) % heroPhotos.length), 6500);
    return () => clearInterval(timer);
  }, [heroPhotos.length]);

  // Mid-page video carousel: real event videos, with welcome videos as fallback.
  const heroVideos = useMemo(() => {
    const slides = [];
    ranked.forEach((e) => {
      (e.media || []).forEach((m) => {
        if (slides.length >= 4 || !m || m.type !== 'video') return;
        const url = m.url || m.uri;
        if (!url || slides.some((s) => s.url === url)) return;
        slides.push({
          id: `${e.id}-video-${slides.length}`,
          type: 'video',
          url,
          eventId: e.id,
          badge: e.category,
          title: e.title,
          subtitle: eventLocation(e),
        });
      });
    });
    if (slides.length) return slides;
    return SEED_SLIDES.filter((s) => s.type === 'video');
  }, [ranked]);

  const requireAuth = (path) => {
    if (user) navigate(path);
    else navigate('/login', { state: { redirectTo: path } });
  };

  // Event pages are public. Guests can open any published event.
  const openEvent = (id) => navigate(`/event-details/${id}`);

  const toggleFavorite = async (event) => {
    if (!user) {
      openEvent(event.id);
      return;
    }
    try {
      await toggleListField(user.uid, 'favoriteEventIds', event.id, !favorites.includes(event.id));
    } catch {
      // The button state stays unchanged if the update fails.
    }
  };

  const openDiscovery = (params = {}) => {
    const query = new URLSearchParams(params).toString();
    requireAuth(query ? `/event-discovery?${query}` : '/event-discovery');
  };

  return (
    <div className="bg-white">
      {/* Hero */}
      <section className="relative overflow-hidden bg-[#1b0f3b]">
        {heroPhotos.slice(0, 5).map((slide, i) => (
          <img
            key={slide.id || `${slide.url}-${i}`}
            src={slide.url}
            alt=""
            aria-hidden="true"
            className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-1000 ${
              i === heroIndex ? 'opacity-100' : 'opacity-0'
            }`}
          />
        ))}
        <div className="absolute inset-0 bg-gradient-to-r from-[#160a33]/95 via-[#24104f]/85 to-[#160a33]/40" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#160a33]/80 via-transparent to-transparent" />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 pb-16 md:pt-24 md:pb-24">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-2 bg-white/10 border border-white/20 backdrop-blur text-white text-xs font-semibold px-3.5 py-1.5 rounded-full">
              <Sparkles className="w-3.5 h-3.5 text-pink-300" />
              {user ? `Welcome back, ${(displayName || 'friend').split(' ')[0]}` : 'Your event journey starts here'}
            </span>

            <h1 className="font-display text-4xl sm:text-5xl md:text-6xl font-extrabold text-white mt-6 leading-[1.08] tracking-tight">
              Find events you love.
              <span className="block text-transparent bg-clip-text bg-gradient-to-r from-pink-300 via-purple-200 to-white">
                Meet people who get you.
              </span>
            </h1>
            <p className="text-base sm:text-lg text-white/80 mt-5 max-w-xl leading-relaxed">
              Concerts, workshops, food fairs and meetups picked from your interests. Reserve a spot
              and chat with people going to the same event.
            </p>

            {/* Search bar */}
            <button
              type="button"
              onClick={() => openDiscovery()}
              className="mt-8 w-full max-w-xl flex items-center gap-3 bg-white rounded-full p-2 pl-5 text-left shadow-2xl shadow-purple-950/40 hover:shadow-purple-900/50 transition-shadow group"
            >
              <Search className="w-5 h-5 text-gray-400 flex-shrink-0" />
              <span className="flex-1 text-sm sm:text-base text-gray-500 truncate">
                Search events, cities or topics...
              </span>
              <span className="inline-flex items-center gap-1.5 bg-purple-600 group-hover:bg-purple-700 text-white text-sm font-semibold px-5 py-3 rounded-full transition-colors flex-shrink-0">
                Search
                <ArrowRight className="w-4 h-4" />
              </span>
            </button>

            <div className="flex flex-wrap items-center gap-2 mt-4">
              {QUICK_WHEN.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => openDiscovery({ when: item.key })}
                  className="bg-white/10 hover:bg-white/20 border border-white/20 text-white/90 text-xs font-semibold px-3.5 py-1.5 rounded-full transition-colors"
                >
                  {item.label}
                </button>
              ))}
              <span className="inline-flex items-center gap-1.5 text-white/70 text-xs font-medium ml-1">
                <Ticket className="w-3.5 h-3.5" /> Free and paid events
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-7 gap-y-2 mt-10 text-sm text-white/75">
              <span className="flex items-center gap-2">
                <CalendarDays className="w-4 h-4 text-pink-300" /> {events.length} upcoming events
              </span>
              <span className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-pink-300" /> {cities.length} cities and online
              </span>
              <span className="flex items-center gap-2">
                <Users className="w-4 h-4 text-pink-300" /> Groups and real-time chats
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Categories */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-4">
        <div className="flex flex-wrap justify-center sm:justify-between gap-x-4 gap-y-6">
          {CATEGORIES.filter((c) => c.name !== 'All').map((cat) => (
            <button
              key={cat.name}
              type="button"
              onClick={() => openDiscovery({ category: cat.name })}
              className="group flex flex-col items-center gap-2.5 w-16 sm:w-auto"
            >
              <span className="w-16 h-16 sm:w-20 sm:h-20 rounded-full overflow-hidden ring-2 ring-gray-100 group-hover:ring-purple-500 transition-all shadow-sm bg-gray-100">
                <img
                  src={coverFor(cat.name)}
                  alt={cat.name}
                  loading="lazy"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
              </span>
              <span className="text-xs sm:text-sm font-semibold text-gray-700 group-hover:text-purple-700 transition-colors">
                {cat.name}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Featured events */}
      <section className="py-12 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-end justify-between gap-4 mb-8">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-purple-600 mb-2">
                {personalized ? 'Picked for you' : 'Happening soon'}
              </p>
              <h2 className="font-display text-2xl md:text-3xl font-extrabold text-gray-900 tracking-tight">
                {personalized ? 'Recommended for you' : 'Featured upcoming events'}
              </h2>
              <p className="text-gray-500 mt-2 text-sm max-w-xl">
                {personalized
                  ? `Picked from your interests: ${interests.slice(0, 4).join(', ')}. Every event is still open to you.`
                  : 'Hand-picked events from the EventPadi community.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => openDiscovery()}
              className="hidden sm:inline-flex items-center gap-1.5 text-purple-700 hover:text-purple-800 font-semibold text-sm whitespace-nowrap"
            >
              View all events <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {loading ? (
            <PageLoader label="Loading events..." />
          ) : featured.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-gray-200 p-10 text-center">
              <p className="text-sm text-gray-500">No events are published yet. Check back soon.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {featured.map((event) => (
                <div key={event.id} className="relative">
                  <EventCard
                    event={event}
                    matchLabel={personalized ? matchText(event) : ''}
                    isFavorite={favorites.includes(event.id)}
                    onToggleFavorite={user ? toggleFavorite : undefined}
                    onOpen={() => openEvent(event.id)}
                  />
                </div>
              ))}
            </div>
          )}

          <div className="text-center mt-8 sm:hidden">
            <button
              type="button"
              onClick={() => openDiscovery()}
              className="inline-flex items-center gap-1.5 bg-purple-600 hover:bg-purple-700 text-white px-5 py-2.5 rounded-full text-sm font-semibold"
            >
              View all events <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* Explore by city */}
      {CITIES.length > 1 ? (
        <section className="pb-12 sm:pb-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="rounded-3xl bg-[#f8f7fc] border border-gray-100 px-5 sm:px-8 py-7">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <h2 className="font-display text-xl sm:text-2xl font-extrabold text-gray-900">
                    Explore events near you
                  </h2>
                  <p className="text-sm text-gray-500 mt-1">Pick a city and see what is coming up.</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {CITIES.filter((city) => city !== 'All Cities').map((city) => (
                    <button
                      key={city}
                      type="button"
                      onClick={() => openDiscovery({ city })}
                      className="bg-white hover:bg-purple-50 hover:border-purple-300 border border-gray-200 text-gray-800 text-sm font-semibold px-4 py-2 rounded-full transition-colors"
                    >
                      {city}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>
      ) : null}

      {/* Videos */}
      <section className="py-12 sm:py-16 bg-[#f8f7fc]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="mb-8">
            <p className="text-xs font-bold uppercase tracking-widest text-purple-600 mb-2">Watch first</p>
            <h2 className="font-display text-2xl md:text-3xl font-extrabold text-gray-900 tracking-tight">
              Videos from events
            </h2>
            <p className="text-gray-500 mt-2 text-sm">See the vibe before you go. Tap a video to open the event.</p>
          </div>
          <MediaCarousel
            slides={heroVideos}
            height={360}
            onPressSlide={(slide) => slide?.eventId && openEvent(slide.eventId)}
          />
        </div>
      </section>

      {/* How it works */}
      <section className="py-14 sm:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-xl mb-10">
            <p className="text-xs font-bold uppercase tracking-widest text-purple-600 mb-2">Simple steps</p>
            <h2 className="font-display text-2xl md:text-3xl font-extrabold text-gray-900 tracking-tight">
              How EventPadi works
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {STEPS.map((step, index) => (
              <div key={step.title} className="relative">
                <div className="flex items-center gap-4 mb-4">
                  <div className="w-12 h-12 bg-purple-50 rounded-2xl flex items-center justify-center flex-shrink-0">
                    <step.icon className="w-6 h-6 text-purple-600" />
                  </div>
                  <span className="font-display text-4xl font-extrabold text-gray-100 select-none">
                    0{index + 1}
                  </span>
                </div>
                <h3 className="text-lg font-bold text-gray-900 mb-2">{step.title}</h3>
                <p className="text-gray-600 text-sm leading-relaxed">{step.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="pb-16 sm:pb-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#2a1160] via-purple-700 to-pink-600 px-6 sm:px-12 py-12 sm:py-16">
            <div className="absolute -right-16 -top-16 w-64 h-64 rounded-full bg-white/10 blur-2xl" />
            <div className="relative max-w-2xl">
              <h2 className="font-display text-2xl sm:text-4xl font-extrabold text-white leading-tight">
                {user ? 'Your next great event is waiting.' : 'Ready to find your next favourite event?'}
              </h2>
              <p className="text-purple-100 text-base sm:text-lg mt-4">
                {user
                  ? 'Save events, reserve your spot and plan with people who love what you love.'
                  : 'Join other event lovers, save your favourites and plan together. It takes less than a minute.'}
              </p>
              {user ? (
                <button
                  type="button"
                  onClick={() => navigate('/event-discovery')}
                  className="mt-7 inline-flex items-center gap-2 bg-white text-purple-700 hover:bg-gray-50 px-7 py-3.5 rounded-full text-base font-semibold shadow-lg transition-colors"
                >
                  Explore events <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <div className="flex flex-col sm:flex-row gap-3 mt-7">
                  <Link
                    to="/signup"
                    className="inline-flex items-center justify-center gap-2 bg-white text-purple-700 hover:bg-gray-50 px-7 py-3.5 rounded-full text-base font-semibold shadow-lg transition-colors"
                  >
                    Join EventPadi now <ArrowRight className="w-4 h-4" />
                  </Link>
                  <Link
                    to="/login"
                    className="inline-flex items-center justify-center border border-white/60 text-white hover:bg-white/10 px-7 py-3.5 rounded-full text-base font-semibold transition-colors"
                  >
                    I already have an account
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
