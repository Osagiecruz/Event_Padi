import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  PlusCircle, Users, CalendarDays, Bell, TrendingUp, Clock, BadgeCheck, ShieldAlert, ChevronRight, QrCode,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  subscribeEvents, subscribeOrganizerRegistrations, subscribeNotifications, markNotificationRead,
  undoCheckInRegistration,
  isVerifiedOrganizer, EVENT_STATUS_LABEL, ORGANIZER_STATUS_LABEL,
} from '../lib/api';
import { formatDateLong, formatPrice, timeAgo } from '../lib/format';
import { Avatar, Notice, PageLoader } from './ui';
import { coverFor } from '../lib/catalog';

export default function OrganizerDashboard() {
  const navigate = useNavigate();
  const { user, profile, displayName } = useAuth();
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [registrations, setRegistrations] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [error, setError] = useState('');

  const undoCheckIn = async (eventId, uid, name = '') => {
    setError('');
    try {
      await undoCheckInRegistration(eventId, uid);
    } catch (err) {
      setError(
        err?.code === 'permission-denied'
          ? 'You can only change check-ins for your own events.'
          : `Could not undo the check-in for ${name || 'this guest'}. Try again.`
      );
    }
  };

  const admin = profile?.role === 'admin';
  const organizer = profile?.role === 'organizer' || admin;

  useEffect(() => {
    if (!user) return undefined;
    return subscribeEvents((list) => {
      setEvents(list);
      setLoading(false);
    }, undefined, user.uid);
  }, [user]);

  const hosted = useMemo(
    () => events.filter((e) => e.createdBy && e.createdBy === user?.uid).sort((a, b) => new Date(b.dateISO) - new Date(a.dateISO)),
    [events, user]
  );
  const eventIds = useMemo(() => hosted.map((e) => e.id), [hosted]);

  useEffect(() => subscribeOrganizerRegistrations(eventIds, setRegistrations), [eventIds.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!user) return undefined;
    return subscribeNotifications(user.uid, setNotifications);
  }, [user]);

  const stats = useMemo(() => {
    const byEvent = {};
    hosted.forEach((e) => {
      byEvent[e.id] = { total: 0, checkedIn: 0, recent: [] };
    });
    registrations.forEach((r) => {
      if (!byEvent[r.eventId]) byEvent[r.eventId] = { total: 0, checkedIn: 0, recent: [] };
      byEvent[r.eventId].total += 1;
      if (r.checkedInAt) byEvent[r.eventId].checkedIn += 1;
      if (byEvent[r.eventId].recent.length < 5) byEvent[r.eventId].recent.push(r);
    });
    return byEvent;
  }, [hosted, registrations]);

  const totalRegistrations = registrations.length;
  const totalCheckedIn = registrations.filter((r) => r.checkedInAt).length;
  const totalPublished = hosted.filter((e) => e.status === 'published').length;
  const totalPending = hosted.filter((e) => e.status === 'pending').length;
  // Money from tickets that were paid through the checkout.
  const totalPaid = useMemo(
    () => registrations.reduce((sum, r) => sum + (Number(r.payment?.amount) || 0), 0),
    [registrations]
  );

  const unread = notifications.filter((n) => !n.read);

  if (loading) return <PageLoader label="Loading your dashboard..." />;

  if (!organizer) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-8">
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-7">
          <ShieldAlert className="w-7 h-7 text-purple-600 mb-3" />
          <h1 className="text-2xl font-extrabold text-gray-900 mb-2">Organizer dashboard</h1>
          <p className="text-sm text-gray-600">
            This dashboard is for event organizers. Switch to an organizer account and complete verification to host events and track attendees.
          </p>
          <Link to="/organizer-verify" className="inline-block mt-4 bg-purple-600 hover:bg-purple-700 text-white px-5 py-2.5 rounded-xl font-semibold text-sm">
            Become an organizer
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-3xl font-extrabold text-gray-900">Organizer dashboard</h1>
          <p className="text-gray-500 text-sm mt-1">
            Welcome, {displayName}. Track registrations and event review status.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <Link
            to="/organizer/check-in"
            className="inline-flex items-center justify-center gap-2 border border-purple-600 text-purple-700 hover:bg-purple-50 px-5 py-2.5 rounded-xl font-semibold text-sm"
          >
            <QrCode className="w-4 h-4" /> Scan tickets
          </Link>
          {isVerifiedOrganizer(profile) ? (
            <Link
              to="/create-event"
              className="inline-flex items-center justify-center gap-2 bg-purple-600 hover:bg-purple-700 text-white px-5 py-2.5 rounded-xl font-semibold text-sm"
            >
              <PlusCircle className="w-4 h-4" /> Create event
            </Link>
          ) : (
            <Link
              to="/organizer-verify"
              className="inline-flex items-center justify-center gap-2 border border-purple-600 text-purple-700 hover:bg-purple-50 px-5 py-2.5 rounded-xl font-semibold text-sm"
            >
              <BadgeCheck className="w-4 h-4" />
              {profile?.organizerStatus === 'pending' ? 'Verification under review' : 'Complete verification'}
            </Link>
          )}
        </div>
      </div>

      {!isVerifiedOrganizer(profile) ? (
        <Notice
          type="success"
          message={
            profile?.organizerStatus === 'pending'
              ? 'Your organizer verification is under review. You can create events once it is approved.'
              : `Organizer status: ${ORGANIZER_STATUS_LABEL[profile?.organizerStatus || 'unverified']}. Verify your identity to create events.`
          }
        />
      ) : null}

      {error ? <Notice type="error" message={error} onClose={() => setError('')} /> : null}

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
        <StatCard icon={Users} label="Total registrations" value={totalRegistrations} />
        <StatCard icon={QrCode} label="Checked in" value={totalCheckedIn} />
        <StatCard icon={CalendarDays} label="Published events" value={totalPublished} />
        <StatCard icon={Clock} label="Waiting for review" value={totalPending} />
        <StatCard icon={TrendingUp} label="Paid ticket sales" value={totalPaid ? formatPrice(totalPaid) : '₦0'} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-5">
          <h2 className="text-xl font-extrabold text-gray-900">Your events</h2>
          {hosted.length === 0 ? (
            <div className="bg-white rounded-2xl border border-gray-100 p-6 text-sm text-gray-500">
              You have not created an event yet.{' '}
              {isVerifiedOrganizer(profile) ? (
                <Link to="/create-event" className="text-purple-600 font-semibold">Create your first event →</Link>
              ) : (
                <Link to="/organizer-verify" className="text-purple-600 font-semibold">Complete verification →</Link>
              )}
            </div>
          ) : (
            hosted.map((event) => {
              const s = stats[event.id] || { total: 0, checkedIn: 0, recent: [] };
              const badge =
                event.status === 'published'
                  ? 'bg-emerald-100 text-emerald-700'
                  : event.status === 'rejected'
                    ? 'bg-red-100 text-red-700'
                    : 'bg-amber-100 text-amber-700';
              return (
                <div key={event.id} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                    <img
                      src={event.coverImage || event.media?.find((m) => m.type === 'image')?.url || coverFor(event.category)}
                      alt={event.title}
                      className="w-16 h-14 rounded-2xl object-cover bg-gray-100 flex-shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-bold text-gray-900">{event.title}</h3>
                        <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${badge}`}>
                          {EVENT_STATUS_LABEL[event.status] || event.status}
                        </span>
                      </div>
                      <p className="text-xs text-gray-500 mt-1">
                        {formatDateLong(event.dateISO)} · {event.time || 'Time not set'} · {formatPrice(event.price)}
                      </p>
                      {event.status === 'rejected' && event.reviewNote ? (
                        <p className="text-xs text-red-600 mt-1">Reviewer note: {event.reviewNote}</p>
                      ) : null}
                      {event.status === 'pending' ? (
                        <p className="text-xs text-amber-600 mt-1">Waiting for the review team. It is not visible to the public yet.</p>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="text-center">
                        <p className="text-2xl font-extrabold text-purple-700">{s.total}</p>
                        <p className="text-[11px] text-gray-500">registered</p>
                        <p className="text-[11px] text-emerald-600 font-semibold mt-0.5">{s.checkedIn} checked in</p>
                      </div>
                      <button
                        onClick={() => navigate(`/event-details/${event.id}`)}
                        className="p-2 rounded-xl border border-gray-200 hover:bg-gray-50"
                        aria-label="Open event"
                      >
                        <ChevronRight className="w-4 h-4 text-gray-600" />
                      </button>
                    </div>
                  </div>

                  {s.recent.length > 0 ? (
                    <div className="mt-4 pt-4 border-t border-gray-100">
                      <p className="text-xs font-bold uppercase tracking-wide text-gray-400 mb-2">Latest attendees</p>
                      <div className="divide-y divide-gray-50">
                        {s.recent.map((r) => (
                          <div key={r.id} className="flex items-center gap-3 py-2">
                            <Avatar name={r.userName || 'U'} src={r.userPhoto} size="sm" />
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-semibold text-gray-900 truncate">{r.userName || 'EventPadi user'}</p>
                              <p className="text-xs text-gray-500 truncate">{r.userEmail || ''}</p>
                            </div>
                            {r.checkedInAt ? (
                              <span className="text-[11px] font-semibold text-emerald-600 flex-shrink-0 mr-2">Checked in</span>
                            ) : null}
                            {r.checkedInAt ? (
                              <button
                                type="button"
                                onClick={() => undoCheckIn(r.eventId, r.uid, r.userName)}
                                className="text-[11px] font-semibold text-purple-700 border border-purple-200 hover:bg-purple-50 px-2 py-0.5 rounded-lg flex-shrink-0 mr-2"
                              >
                                Undo
                              </button>
                            ) : null}
                            {r.payment ? (
                              <span className="text-[11px] font-semibold text-emerald-600 flex-shrink-0 mr-2">
                                Paid {formatPrice(r.payment.amount)}
                              </span>
                            ) : null}
                            <span className="text-[11px] text-gray-400 flex-shrink-0">{r.createdAt ? timeAgo(r.createdAt) : 'Just now'}</span>
                          </div>
                        ))}
                      </div>
                      {s.total > s.recent.length ? (
                        <p className="text-xs text-gray-500 mt-2">and {s.total - s.recent.length} more attendees.</p>
                      ) : null}
                    </div>
                  ) : (
                    <p className="text-xs text-gray-500 mt-4 pt-4 border-t border-gray-100">No registrations yet.</p>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Notifications */}
        <div>
          <h2 className="text-xl font-extrabold text-gray-900 mb-5 flex items-center gap-2">
            <Bell className="w-5 h-5 text-purple-600" /> Notifications
            {unread.length ? (
              <span className="text-xs font-bold bg-purple-600 text-white px-2 py-0.5 rounded-full">{unread.length} new</span>
            ) : null}
          </h2>
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
            {notifications.length === 0 ? (
              <p className="text-sm text-gray-500">When someone reserves a spot for your event, you will see it here.</p>
            ) : (
              <div className="divide-y divide-gray-100">
                {notifications.slice(0, 20).map((n) => (
                  <button
                    key={n.id}
                    onClick={() => !n.read && markNotificationRead(n.id).catch(() => setError('Could not update the notification.'))}
                    className="w-full text-left py-3 flex items-start gap-3"
                  >
                    <span className={`mt-1 w-2 h-2 rounded-full flex-shrink-0 ${n.read ? 'bg-gray-200' : 'bg-purple-600'}`} />
                    <span className="min-w-0">
                      <span className={`block text-sm ${n.read ? 'text-gray-600' : 'font-semibold text-gray-900'}`}>
                        {n.message || `${n.actorName || 'Someone'} registered for your event.`}
                      </span>
                      <span className="block text-xs text-gray-500 mt-0.5">{timeAgo(n.createdAt)}</span>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function StatCard({ icon: Icon, label, value }) {
  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
      <div className="w-9 h-9 rounded-xl bg-purple-50 flex items-center justify-center mb-3">
        {React.createElement(Icon, { className: 'w-4 h-4 text-purple-600' })}
      </div>
      <p className="text-2xl font-extrabold text-gray-900">{value}</p>
      <p className="text-xs text-gray-500 mt-1">{label}</p>
    </div>
  );
}
