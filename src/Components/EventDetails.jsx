import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft, Calendar, Clock, MapPin, Users, Heart, Share2, Building2, Ticket, CheckCircle2, MessageCircle, ShieldAlert,
  Download, ExternalLink, Navigation, Sparkles,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  subscribeEvents, subscribeDiscussions, postDiscussion, toggleListField, eventLocation,
  registerForEvent, cancelRegistration, subscribeAttendees, requestConversation,
  EVENT_STATUS_LABEL, ORGANIZER_STATUS_LABEL,
} from '../lib/api';
import { formatDateLong, formatPrice, timeAgo, googleCalendarUrl, calendarFile, mapsUrl } from '../lib/format';
import { startTicketCheckout, verifyTicketPayment } from '../lib/tickets';
import { CATEGORY_COLORS } from '../theme';
import EventCard from './EventCard';
import MediaCarousel from './MediaCarousel';
import { coverFor, eventWhenLabel } from '../lib/catalog';
import { Avatar, Button, EmptyState, Notice, PageLoader } from './ui';

export default function EventDetails() {
  const { eventId } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, profile, displayName } = useAuth();
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [discussions, setDiscussions] = useState([]);
  const [attendees, setAttendees] = useState([]);
  const [question, setQuestion] = useState('');
  const [tab, setTab] = useState('about');
  const [posting, setPosting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [notice, setNotice] = useState({ type: 'error', message: '' });
  const [calendarOffer, setCalendarOffer] = useState(false);
  const verifyStarted = useRef(false);

  useEffect(() => subscribeEvents((list) => {
    setEvents(list);
    setLoading(false);
  }, undefined, user?.uid), [user?.uid]);

  // Questions and the attendee list need an account. Guests still see the
  // event page without them.
  useEffect(() => {
    if (!user) {
      setDiscussions([]);
      return undefined;
    }
    return subscribeDiscussions(eventId, setDiscussions);
  }, [eventId, user]);

  useEffect(() => {
    if (!user) {
      setAttendees([]);
      return undefined;
    }
    return subscribeAttendees(eventId, setAttendees);
  }, [eventId, user]);

  const event = useMemo(() => events.find((e) => e.id === eventId), [events, eventId]);
  const related = useMemo(
    () => events.filter((e) => e.id !== eventId && e.status === 'published' && e.category === event?.category).slice(0, 3),
    [events, eventId, event]
  );

  const going = profile?.rsvpEventIds || [];
  const favorites = profile?.favoriteEventIds || [];
  const returnReference = searchParams.get('reference') || searchParams.get('trxref') || '';

  // Paystack sends the buyer back to this page with a reference. Check the
  // payment with the server. The server saves the ticket, then we add the
  // event to the buyer's list so the app shows it.
  useEffect(() => {
    if (!event || !user || !returnReference || verifyStarted.current) return;
    verifyStarted.current = true;
    const eventForTicket = event;
    const reference = returnReference;
    (async () => {
      setChecking(true);
      setNotice({ type: 'success', message: 'Checking your payment...' });
      try {
        const token = await user.getIdToken();
        const result = await verifyTicketPayment(token, reference);
        if (!result.ok || !result.payment) {
          throw new Error(result.error || 'We have not seen your payment yet. If you were charged, wait a moment and refresh.');
        }
        const alreadyGoing = (profile?.rsvpEventIds || []).includes(eventForTicket.id);
        if (!alreadyGoing) {
          try {
            await toggleListField(user.uid, 'rsvpEventIds', eventForTicket.id, true);
          } catch {
            // The ticket is saved on the server. The list updates on the next sign-in.
          }
        }
        setNotice({ type: 'success', message: "Payment received. You're going! Your ticket is saved." });
        setCalendarOffer(true);
      } catch (err) {
        verifyStarted.current = false;
        setNotice({ type: 'error', message: err?.message || 'Could not check your payment. Try again in a moment.' });
      } finally {
        setChecking(false);
        // Remove the reference from the link so a refresh does not check it again.
        navigate(`/event-details/${eventId}`, { replace: true });
      }
    })();
  }, [event, user, profile, displayName, eventId, returnReference, navigate]);

  if (loading) return <PageLoader label="Loading event..." />;

  if (!event) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16">
        <EmptyState
          icon={Calendar}
          title={events.some((e) => e.id === eventId) ? 'This event is not published' : 'Event not found'}
          message="This event may have been removed, or it is still waiting for review."
          action={
            <Link to="/event-discovery" className="px-4 py-2 rounded-xl bg-purple-600 text-white text-sm font-semibold">
              Browse events
            </Link>
          }
        />
      </div>
    );
  }

  const isGoing = going.includes(event.id);
  const isFavorite = favorites.includes(event.id);
  // Paid events use the Paystack checkout. Built-in sample events stay free.
  const isPaidEvent = event.source === 'custom' && Number(event.price) > 0;
  const isOwner = event.createdBy && event.createdBy === user?.uid;
  const isPending = event.status === 'pending';
  const isRejected = event.status === 'rejected';
  const color = CATEGORY_COLORS[event.category] || '#7C3AED';
  const attendeesCount = attendees.length;
  const canSeeAttendees = isGoing || isOwner;
  const mediaItems = (event.media || []).filter((m) => m && (m.url || m.uri));
  const photos = mediaItems.filter((m) => m.type !== 'video');
  const videos = mediaItems.filter((m) => m.type === 'video');
  const heroSlides = mediaItems.length
    ? mediaItems
    : [{ type: 'image', url: event.coverImage || coverFor(event.category) }];
  const locationText = eventLocation(event);
  const whenLabel = eventWhenLabel(event.dateISO);
  const calendarLink = googleCalendarUrl(event, locationText);
  const directionsLink = mapsUrl(event, locationText);

  // This page is public. Guests must sign in before they reserve, save, chat
  // or ask a question. After sign-in they come back to this event.
  const requireLogin = () => navigate('/login', { state: { redirectTo: `/event-details/${eventId}` } });

  const downloadCalendar = () => {
    const data = calendarFile(event, locationText);
    if (!data) return;
    const blob = new Blob([data], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${(event.title || 'event').replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.ics`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setNotice({ type: 'success', message: 'Calendar file downloaded. Open it to save the event to your calendar.' });
  };

  const toggleGoing = async () => {
    setNotice({ type: 'error', message: '' });
    if (!user) return requireLogin();
    if (isPending || isRejected) {
      return setNotice({ type: 'error', message: 'This event is not published yet, so reservations are not open.' });
    }
    setBusy(true);
    try {
      if (isGoing) {
        await cancelRegistration(event, user.uid);
        setCalendarOffer(false);
        setNotice({ type: 'success', message: 'Reservation cancelled.' });
      } else {
        await registerForEvent(event, user, displayName || user.email, profile?.photoURL || '');
        setNotice({
          type: 'success',
          message: "You're going! Meet other attendees in the Attendees section below.",
        });
        setCalendarOffer(true);
      }
    } catch {
      setNotice({ type: 'error', message: 'Could not save your reservation. Please try again.' });
    } finally {
      setBusy(false);
    }
  };

  // Start the Paystack checkout page for a paid ticket. When the buyer pays,
  // Paystack sends them back here with a reference.
  const buyTicket = async () => {
    setNotice({ type: 'error', message: '' });
    if (!user) return requireLogin();
    if (isPending || isRejected) {
      return setNotice({ type: 'error', message: 'This event is not published yet, so ticket sales are not open.' });
    }
    setBusy(true);
    try {
      const token = await user.getIdToken();
      const { authorizationUrl } = await startTicketCheckout(token, event.id);
      window.location.assign(authorizationUrl);
    } catch (err) {
      setNotice({ type: 'error', message: err?.message || 'Could not start checkout. Please try again.' });
    } finally {
      setBusy(false);
    }
  };

  const toggleFavorite = async () => {
    if (!user) return requireLogin();
    try {
      await toggleListField(user.uid, 'favoriteEventIds', event.id, !isFavorite);
    } catch {
      setNotice({ type: 'error', message: 'Could not update saved events.' });
    }
  };

  const messageAttendee = async (attendee) => {
    setNotice({ type: 'error', message: '' });
    if (!user) return requireLogin();
    try {
      const cid = await requestConversation(event, user.uid, attendee.uid, displayName || user.email);
      navigate(`/contact-chat?cid=${cid}`);
    } catch {
      setNotice({ type: 'error', message: 'Could not open a chat request. Make sure you are going to this event, then try again.' });
    }
  };

  const shareEvent = async () => {
    const text = `${event.title} — ${formatDateLong(event.dateISO)} at ${eventLocation(event)}. Found on EventPadi.`;
    try {
      if (navigator.share) {
        await navigator.share({ title: event.title, text, url: window.location.href });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(`${text} ${window.location.href}`);
        setNotice({ type: 'success', message: 'Event link copied to clipboard.' });
      }
    } catch {
      // User cancelled the share sheet.
    }
  };

  const submitQuestion = async () => {
    if (!user) return requireLogin();
    if (!question.trim()) return;
    setPosting(true);
    try {
      await postDiscussion(
        event.id,
        { uid: user.uid, displayName: displayName || user.email, photoURL: profile?.photoURL || '' },
        question.trim(),
        profile?.photoURL || ''
      );
      setQuestion('');
    } catch {
      setNotice({ type: 'error', message: 'Could not post your question. Please try again.' });
    } finally {
      setPosting(false);
    }
  };

  const tabs = [
    { key: 'about', label: 'About the event' },
    { key: 'schedule', label: 'Event schedule' },
    { key: 'organizers', label: 'Meet the organizers' },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
      <button
        onClick={() => (user ? navigate(-1) : navigate('/'))}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-purple-600 mb-4"
      >
        <ArrowLeft className="w-4 h-4" /> Back
      </button>

      {isPending || isRejected ? (
        <Notice
          type={isPending ? 'success' : 'error'}
          message={
            isPending
              ? 'This event is waiting for review. Only you can see it right now. It will appear for everyone once it is approved.'
              : `This event was not approved.${event.reviewNote ? ` Reviewer note: ${event.reviewNote}` : ''}`
          }
        />
      ) : null}

      {/* Hero */}
      <div className="relative mb-6">
        <MediaCarousel slides={heroSlides} height={320} showCaptions={false} showDots={heroSlides.length > 1} />
        <div className="flex sm:flex-col gap-2 absolute top-3 left-3">
          <button
            onClick={toggleFavorite}
            className="inline-flex items-center justify-center gap-2 bg-white/90 hover:bg-white px-3.5 py-2 rounded-xl text-xs font-semibold text-gray-900 shadow-sm"
          >
            <Heart className={`w-4 h-4 ${isFavorite ? 'fill-current text-pink-500' : ''}`} />
            {isFavorite ? 'Saved' : 'Save'}
          </button>
          <button
            onClick={shareEvent}
            className="inline-flex items-center justify-center gap-2 bg-white/90 hover:bg-white px-3.5 py-2 rounded-xl text-xs font-semibold text-gray-900 shadow-sm"
          >
            <Share2 className="w-4 h-4" /> Share
          </button>
        </div>
        <div className="rounded-3xl p-6 sm:p-8 text-white mt-4" style={{ background: `linear-gradient(135deg, ${color}, #7C3AED)` }}>
          <div className="flex flex-col sm:flex-row sm:items-center gap-6">
          <div className="flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-block bg-white/20 px-3 py-1 rounded-full text-xs font-bold">{event.category}</span>
              {whenLabel ? (
                <span className="inline-flex items-center gap-1.5 bg-white/20 px-3 py-1 rounded-full text-xs font-semibold">
                  <Sparkles className="w-3.5 h-3.5" /> {whenLabel}
                </span>
              ) : null}
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold mt-3 leading-tight">{event.title}</h1>
            <div className="flex flex-wrap gap-x-5 gap-y-2 mt-4 text-sm text-white/90">
              <span className="flex items-center gap-1.5"><Calendar className="w-4 h-4" /> {formatDateLong(event.dateISO)}</span>
              {event.time ? <span className="flex items-center gap-1.5"><Clock className="w-4 h-4" /> {event.time}</span> : null}
              <span className="flex items-center gap-1.5">
                <MapPin className="w-4 h-4" /> {eventLocation(event)}
              </span>
            </div>
          </div>
          </div>
        </div>
      </div>

      <Notice type={notice.type} message={notice.message} onClose={() => setNotice({ type: 'error', message: '' })} />

      {/* Offered right after an RSVP or a paid ticket is confirmed. */}
      {calendarOffer && calendarLink ? (
        <div className="bg-white rounded-2xl border border-purple-200 shadow-sm p-4 sm:p-5 mb-6 flex flex-col md:flex-row md:items-center gap-4">
          <div className="flex items-start gap-3 flex-1">
            <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <p className="font-semibold text-gray-900">You're going! Add it to your calendar?</p>
              <p className="text-sm text-gray-500 mt-0.5">
                Save the date and get a reminder 1 day and 1 hour before it starts.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={calendarLink}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl bg-purple-600 px-4 py-2 text-sm font-semibold text-white hover:bg-purple-700"
            >
              <Calendar className="w-4 h-4" /> Google Calendar
            </a>
            <button
              type="button"
              onClick={downloadCalendar}
              className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
            >
              <Download className="w-4 h-4" /> .ics file
            </button>
            <button
              type="button"
              onClick={() => setCalendarOffer(false)}
              className="text-sm font-medium text-gray-500 hover:text-gray-700 px-2 py-2"
            >
              No thanks
            </button>
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left */}
        <div className="lg:col-span-2 space-y-6">
          {mediaItems.length ? (
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 sm:p-5 space-y-4">
              <h2 className="text-lg font-bold text-gray-900">Photos & videos</h2>
              {photos.length ? (
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide text-gray-500 mb-2">Photos</p>
                  <div className="flex gap-3 overflow-x-auto pb-1">
                    {photos.map((item, i) => (
                      <div key={`${item.url}-${i}`} className="flex-shrink-0 w-64 sm:w-72 rounded-xl overflow-hidden border border-gray-100 bg-[#0f0b24] p-2">
                        <img
                          src={item.url}
                          alt={`${event.title} photo ${i + 1}`}
                          className="w-full h-full aspect-video object-contain rounded-lg"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
              {videos.length ? (
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide text-gray-500 mb-2">Videos</p>
                  <div className="flex gap-3 overflow-x-auto pb-1">
                    {videos.map((item, i) => (
                      <div key={`${item.url}-${i}`} className="flex-shrink-0 w-64 sm:w-72 rounded-xl overflow-hidden border border-gray-100 bg-black p-2">
                        <video
                          src={item.url}
                          controls
                          playsInline
                          preload="metadata"
                          className="w-full h-full aspect-video object-contain rounded-lg"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm">
            <div className="border-b border-gray-100 px-5 flex gap-6 overflow-x-auto">
              {tabs.map((t) => (
                <button
                  key={t.key}
                  onClick={() => setTab(t.key)}
                  className={`py-4 text-sm font-semibold whitespace-nowrap border-b-2 transition-colors ${
                    tab === t.key ? 'border-purple-600 text-purple-600' : 'border-transparent text-gray-500 hover:text-gray-800'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <div className="p-5 sm:p-6">
              {tab === 'about' && (
                <p className="text-gray-700 leading-relaxed whitespace-pre-line">
                  {event.description || 'The organizer has not added a description yet.'}
                </p>
              )}
              {tab === 'schedule' && (
                event.schedule?.length ? (
                  <div className="space-y-3">
                    {event.schedule.map((item, i) => (
                      <div key={`${item.time}-${i}`} className="flex items-center gap-4 p-4 bg-gray-50 rounded-xl">
                        <div className="w-12 h-12 bg-purple-100 rounded-xl flex items-center justify-center flex-shrink-0">
                          <Clock className="w-5 h-5 text-purple-600" />
                        </div>
                        <div>
                          <p className="text-sm text-purple-600 font-semibold">{item.time}</p>
                          <p className="font-medium text-gray-900">{item.title}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-gray-500 text-sm">The organizer has not published a schedule yet.</p>
                )
              )}
              {tab === 'organizers' && (
                <div className="space-y-4">
                  {(event.organizers?.length ? event.organizers : [{ name: 'EventPadi organizer', role: 'Organizer' }]).map((org) => (
                    <div key={org.name} className="flex items-center gap-3">
                      <div className="w-12 h-12 bg-purple-50 rounded-full flex items-center justify-center">
                        <Building2 className="w-6 h-6 text-purple-600" />
                      </div>
                      <div>
                        <p className="font-semibold text-gray-900">{org.name}</p>
                        <p className="text-sm text-gray-500">{org.role}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Attendees */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 sm:p-6">
            <h2 className="text-lg font-bold text-gray-900 mb-1 flex items-center gap-2">
              <Users className="w-5 h-5 text-purple-600" /> Who is going
            </h2>
            <p className="text-sm text-gray-500 mb-4">
              Only people going to this event can message each other. Every chat needs the other person to accept your request first.
            </p>
            {!canSeeAttendees ? (
              <p className="text-sm text-gray-500">
                {user
                  ? 'Reserve your spot to see who is going and to message them.'
                  : 'Sign in and reserve your spot to see who is going and to message them.'}
              </p>
            ) : attendees.length === 0 ? (
              <p className="text-sm text-gray-500">No reservations yet. Be the first to reserve a spot.</p>
            ) : (
              <div className="divide-y divide-gray-100">
                {attendees.map((a) => (
                  <div key={a.id} className="flex items-center gap-3 py-3">
                    <Avatar name={a.userName || 'U'} src={a.userPhoto} size="sm" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-gray-900 truncate">{a.userName || 'EventPadi user'}</p>
                      <p className="text-xs text-gray-500">Going{a.createdAt ? ` · ${timeAgo(a.createdAt)}` : ''}</p>
                    </div>
                    {user && a.uid !== user.uid ? (
                      isGoing ? (
                        <button
                          onClick={() => messageAttendee(a)}
                          className="inline-flex items-center gap-1.5 border border-purple-600 text-purple-700 hover:bg-purple-50 px-3 py-1.5 rounded-xl text-xs font-semibold"
                        >
                          <MessageCircle className="w-3.5 h-3.5" /> Message
                        </button>
                      ) : null
                    ) : (
                      <span className="text-xs font-semibold text-gray-500">You</span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Q&A */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 sm:p-6">
            <h2 className="text-lg font-bold text-gray-900 mb-4">Questions & answers</h2>
            {user ? (
              <>
                <textarea
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="Ask the organizer or other attendees..."
                  rows={3}
                  className="w-full p-3 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500 resize-none"
                />
                <div className="flex justify-end mt-3">
                  <button
                    onClick={submitQuestion}
                    disabled={posting || !question.trim()}
                    className="bg-purple-600 hover:bg-purple-700 disabled:bg-purple-300 text-white px-5 py-2 rounded-xl text-sm font-semibold"
                  >
                    {posting ? 'Posting...' : 'Post question'}
                  </button>
                </div>
              </>
            ) : (
              <div className="rounded-xl bg-[#f8f7fc] border border-gray-100 p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                <p className="text-sm text-gray-600 flex-1">
                  Sign in to ask a question and to see what other people asked.
                </p>
                <button
                  onClick={requireLogin}
                  className="border border-purple-600 text-purple-700 hover:bg-purple-50 px-4 py-2 rounded-xl text-sm font-semibold"
                >
                  Sign in to ask
                </button>
              </div>
            )}

            {!user ? null : (
            <div className="mt-6 space-y-4">
              {discussions.length === 0 ? (
                <p className="text-sm text-gray-500">No questions yet. Be the first to ask something.</p>
              ) : (
                discussions.map((d) => (
                  <div key={d.id} className="flex gap-3">
                    <Avatar name={d.authorName} src={d.authorPhoto} size="sm" />
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-gray-900">{d.authorName}</span>
                        <span className="text-xs text-gray-500">{timeAgo(d.createdAt)}</span>
                      </div>
                      <p className="text-gray-700 text-sm mt-1 leading-relaxed">{d.text}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
            )}
          </div>
        </div>

        {/* Right */}
        <div className="space-y-5">
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm text-gray-500">Ticket price</span>
              <span className="text-2xl font-extrabold text-purple-700">{formatPrice(event.price)}</span>
            </div>
            {user ? (
              <p className="text-sm text-gray-600 flex items-center gap-1.5 mb-4">
                <Users className="w-4 h-4" /> {attendeesCount.toLocaleString()} people going
              </p>
            ) : (
              <p className="text-sm text-gray-600 mb-4">Sign in to reserve your spot.</p>
            )}
            {event.status !== 'pending' && event.status !== 'rejected' ? (
              isPaidEvent ? (
                isGoing ? (
                  <Button
                    title="You're going · Ticket paid"
                    icon={CheckCircle2}
                    variant="outline"
                    disabled
                    className="w-full"
                  />
                ) : (
                  <Button
                    title={`Buy ticket · ${formatPrice(event.price)}`}
                    icon={Ticket}
                    onClick={buyTicket}
                    loading={busy || checking}
                    className="w-full"
                  />
                )
              ) : (
                <Button
                  title={isGoing ? "You're going · Tap to cancel" : 'Reserve your spot'}
                  icon={isGoing ? CheckCircle2 : Ticket}
                  variant={isGoing ? 'outline' : 'primary'}
                  onClick={toggleGoing}
                  loading={busy}
                  className="w-full"
                />
              )
            ) : (
              <div className="flex items-center gap-2 text-sm text-gray-500">
                <ShieldAlert className="w-4 h-4" />
                {EVENT_STATUS_LABEL[event.status] || event.status}
              </div>
            )}
            {isGoing ? (
              <Link
                to={`/ticket/${event.id}`}
                className="mt-2 inline-flex w-full items-center justify-center gap-2 border border-purple-600 text-purple-700 hover:bg-purple-50 px-4 py-2.5 rounded-xl text-sm font-semibold"
              >
                <Ticket className="w-4 h-4" /> View ticket
              </Link>
            ) : null}
            {isPaidEvent && !isGoing ? (
              <p className="text-xs text-gray-500 mt-3 text-center">
                Secure checkout by Paystack. Your ticket is saved after the payment is confirmed.
              </p>
            ) : null}
            {isOwner ? (
              <Link to="/organizer" className="block text-center mt-3 text-xs font-semibold text-purple-600 hover:text-purple-700">
                Open organizer dashboard
              </Link>
            ) : null}
          </div>

          {isOwner ? (
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
              <h3 className="font-bold text-gray-900 mb-2">Review status</h3>
              <p className="text-sm text-gray-600">
                {EVENT_STATUS_LABEL[event.status] || event.status}
                {profile?.role === 'organizer' && event.status === 'pending'
                  ? ` · Organizer: ${ORGANIZER_STATUS_LABEL[profile.organizerStatus] || profile.organizerStatus}`
                  : ''}
              </p>
            </div>
          ) : null}

          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 space-y-2.5">
            <h3 className="font-bold text-gray-900">Plan your visit</h3>
            {whenLabel ? (
              <p className="text-sm text-gray-600 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-purple-600" /> {whenLabel}
              </p>
            ) : null}
            {calendarLink ? (
              <a
                href={calendarLink}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between gap-2 w-full border border-gray-200 hover:border-purple-300 hover:bg-purple-50 px-3.5 py-2.5 rounded-xl text-sm font-semibold text-gray-800 transition-colors"
              >
                <span className="flex items-center gap-2"><Calendar className="w-4 h-4 text-purple-600" /> Add to Google Calendar</span>
                <ExternalLink className="w-3.5 h-3.5 text-gray-400" />
              </a>
            ) : null}
            <button
              onClick={downloadCalendar}
              className="flex items-center justify-between gap-2 w-full border border-gray-200 hover:border-purple-300 hover:bg-purple-50 px-3.5 py-2.5 rounded-xl text-sm font-semibold text-gray-800 transition-colors"
            >
              <span className="flex items-center gap-2"><Download className="w-4 h-4 text-purple-600" /> Save to phone calendar</span>
              <span className="text-xs font-medium text-gray-400">.ics</span>
            </button>
            {directionsLink ? (
              <a
                href={directionsLink}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between gap-2 w-full border border-gray-200 hover:border-purple-300 hover:bg-purple-50 px-3.5 py-2.5 rounded-xl text-sm font-semibold text-gray-800 transition-colors"
              >
                <span className="flex items-center gap-2"><Navigation className="w-4 h-4 text-purple-600" /> Get directions</span>
                <ExternalLink className="w-3.5 h-3.5 text-gray-400" />
              </a>
            ) : null}
          </div>

          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
            <h3 className="font-bold text-gray-900 mb-3">Location</h3>
            <p className="text-sm text-gray-600 flex items-start gap-2">
              <MapPin className="w-4 h-4 mt-0.5 flex-shrink-0 text-purple-600" />
              <span>
                {event.isOnline ? 'This is an online event. Joining details are shared by the organizer.' : eventLocation(event)}
              </span>
            </p>
          </div>

          {related.length > 0 ? (
            <div>
              <h3 className="font-bold text-gray-900 mb-3">Similar events</h3>
              <div className="space-y-4">
                {related.map((item) => (
                  <div key={item.id} className="relative">
                    <EventCard event={item} onOpen={() => navigate(`/event-details/${item.id}`)} />
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
