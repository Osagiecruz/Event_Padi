import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Calendar, CheckCircle2, Clock, MapPin, QrCode, Ticket as TicketIcon } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { subscribeEvents, subscribeRegistration, registrationId, eventLocation } from '../lib/api';
import { formatDateLong, formatPrice, timeAgo } from '../lib/format';
import { encodeQr } from '../lib/qr';
import { ticketPayload, TICKET_CACHE_KEY } from '../lib/ticketPass';
import { EmptyState, PageLoader } from './ui';

function readCache() {
  try {
    const raw = window.localStorage.getItem(TICKET_CACHE_KEY);
    const data = raw ? JSON.parse(raw) : {};
    return data && typeof data === 'object' ? data : {};
  } catch {
    return {};
  }
}

// The ticket is saved on this device so it opens without internet at the door.
function writeCached(record) {
  try {
    const all = readCache();
    all[record.regId] = record;
    const keys = Object.keys(all).sort((a, b) =>
      String(all[b].savedAt || '').localeCompare(String(all[a].savedAt || ''))
    );
    keys.slice(50).forEach((k) => delete all[k]);
    window.localStorage.setItem(TICKET_CACHE_KEY, JSON.stringify(all));
  } catch {
    // Storage can be full or blocked. The live ticket still shows.
  }
}

export default function Ticket() {
  const { eventId } = useParams();
  const { user } = useAuth();
  const [events, setEvents] = useState([]);
  const [eventsLoading, setEventsLoading] = useState(true);
  const [liveReg, setLiveReg] = useState(null);
  const [cached, setCached] = useState(null);

  const regId = user && eventId ? registrationId(eventId, user.uid) : '';

  useEffect(() => {
    if (regId) setCached(readCache()[regId] || null);
  }, [regId]);

  useEffect(
    () =>
      subscribeEvents(
        (list) => {
          setEvents(list);
          setEventsLoading(false);
        },
        undefined,
        user?.uid
      ),
    [user?.uid]
  );

  useEffect(() => {
    if (!eventId || !user) return undefined;
    return subscribeRegistration(eventId, user.uid, setLiveReg);
  }, [eventId, user]);

  const event = useMemo(() => events.find((e) => e.id === eventId), [events, eventId]);

  useEffect(() => {
    if (!liveReg || !regId) return;
    const summary = event
      ? {
          title: event.title || '',
          dateISO: event.dateISO || '',
          time: event.time || '',
          venue: event.venue || '',
          city: event.city || '',
          isOnline: !!event.isOnline,
          price: Number(event.price) || 0,
        }
      : cached?.event || null;
    const record = {
      regId,
      eventId,
      uid: user?.uid || '',
      userName: liveReg.userName || '',
      userEmail: liveReg.userEmail || '',
      ticketCode: liveReg.ticketCode || '',
      payment: liveReg.payment
        ? {
            amount: Number(liveReg.payment.amount) || 0,
            reference: liveReg.payment.reference || '',
          }
        : null,
      checkedInAt: liveReg.checkedInAt ? liveReg.checkedInAt.toISOString() : '',
      event: summary,
      savedAt: new Date().toISOString(),
    };
    writeCached(record);
    setCached(record);
  }, [liveReg, event, regId, eventId, user?.uid]); // eslint-disable-line react-hooks/exhaustive-deps

  const ticket = liveReg ? { ...(cached || {}), ...liveReg } : cached;

  const payload = ticket ? ticketPayload(eventId, ticket.uid || user?.uid || '', ticket.ticketCode || '') : '';
  const matrix = useMemo(() => {
    if (!payload) return null;
    try {
      return encodeQr(payload);
    } catch {
      return null;
    }
  }, [payload]);

  if (!ticket && eventsLoading) return <PageLoader label="Loading your ticket..." />;

  if (!ticket) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-8">
        <Link to={`/event-details/${eventId}`} className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-purple-600 mb-4">
          <ArrowLeft className="w-4 h-4" /> Back to event
        </Link>
        <EmptyState
          icon={QrCode}
          title="No ticket for this event"
          message="Reserve a spot or buy a ticket first. Then your ticket and QR code show here."
          action={
            <Link to={`/event-details/${eventId}`} className="px-4 py-2 rounded-xl bg-purple-600 text-white text-sm font-semibold">
              Open event
            </Link>
          }
        />
      </div>
    );
  }

  const eventInfo = event || ticket.event || {};
  const title = eventInfo.title || event?.title || 'EventPadi event';
  const locationText = eventLocation(event || eventInfo);
  const checkedIn = !!ticket.checkedInAt;
  const checkedInDate = ticket.checkedInAt ? new Date(ticket.checkedInAt) : null;
  const paidAmount = ticket.payment ? Number(ticket.payment.amount) || 0 : 0;
  const quiet = 4;
  const dim = matrix ? matrix.length + quiet * 2 : 0;
  const cells = [];
  if (matrix) {
    matrix.forEach((row, y) => {
      row.forEach((dark, x) => {
        if (dark) cells.push(<rect key={`${x}-${y}`} x={x + quiet} y={y + quiet} width="1" height="1" />);
      });
    });
  }

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-6">
      <Link to={`/event-details/${eventId}`} className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-purple-600 mb-4">
        <ArrowLeft className="w-4 h-4" /> Back to event
      </Link>

      <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-900 mb-1">Your ticket</h1>
      <p className="text-sm text-gray-500 mb-5">Show this QR code at the door.</p>

      <div className="bg-white rounded-3xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="bg-gradient-to-br from-purple-600 to-pink-500 text-white p-5 sm:p-6">
          <p className="text-xs font-bold uppercase tracking-wide text-white/70">EventPadi ticket</p>
          <h2 className="text-xl sm:text-2xl font-extrabold mt-1 leading-snug">{title}</h2>
          <div className="mt-3 space-y-1.5 text-sm text-white/90">
            {eventInfo.dateISO ? (
              <p className="flex items-center gap-2"><Calendar className="w-4 h-4" /> {formatDateLong(eventInfo.dateISO)}</p>
            ) : null}
            {eventInfo.time ? (
              <p className="flex items-center gap-2"><Clock className="w-4 h-4" /> {eventInfo.time}</p>
            ) : null}
            {locationText ? (
              <p className="flex items-center gap-2"><MapPin className="w-4 h-4" /> {locationText}</p>
            ) : null}
          </div>
        </div>

        <div className="p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wide text-gray-400">Attendee</p>
              <p className="text-base font-bold text-gray-900 truncate">{ticket.userName || user?.displayName || 'EventPadi user'}</p>
              {ticket.userEmail ? <p className="text-xs text-gray-500 truncate">{ticket.userEmail}</p> : null}
            </div>
            {checkedIn ? (
              <span className="inline-flex items-center gap-1.5 bg-emerald-50 text-emerald-700 border border-emerald-200 px-3 py-1.5 rounded-full text-xs font-bold flex-shrink-0">
                <CheckCircle2 className="w-4 h-4" /> Checked in
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 bg-purple-50 text-purple-700 border border-purple-100 px-3 py-1.5 rounded-full text-xs font-bold flex-shrink-0">
                <TicketIcon className="w-4 h-4" /> {paidAmount > 0 ? 'Paid ticket' : 'Free ticket'}
              </span>
            )}
          </div>

          <div className="flex flex-col items-center">
            {matrix ? (
              <div className="bg-white p-3 rounded-2xl border-2 border-gray-900">
                <svg
                  viewBox={`0 0 ${dim} ${dim}`}
                  className="w-56 h-56 sm:w-64 sm:h-64"
                  role="img"
                  aria-label="Ticket QR code"
                  shapeRendering="crispEdges"
                >
                  <rect width={dim} height={dim} fill="#ffffff" />
                  <g fill="#111111">{cells}</g>
                </svg>
              </div>
            ) : (
              <p className="text-sm text-gray-500 bg-gray-50 rounded-2xl p-5 text-center">
                The ticket text is too long to show as a QR code. Give the ticket code below to the organizer.
              </p>
            )}
            {ticket.ticketCode ? (
              <p className="mt-3 text-sm text-gray-600">
                Ticket code: <span className="font-mono font-bold tracking-wider text-gray-900">{ticket.ticketCode}</span>
              </p>
            ) : null}
          </div>

          <div className="mt-5 pt-4 border-t border-gray-100 space-y-1.5 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-gray-500">Ticket</span>
              <span className="font-semibold text-gray-900">
                {paidAmount > 0 ? `Paid · ${formatPrice(paidAmount)}` : 'Free reservation'}
              </span>
            </div>
            {ticket.payment?.reference ? (
              <div className="flex items-center justify-between gap-3">
                <span className="text-gray-500">Payment reference</span>
                <span className="font-mono text-xs text-gray-700 truncate">{ticket.payment.reference}</span>
              </div>
            ) : null}
            {checkedIn && checkedInDate ? (
              <div className="flex items-center justify-between">
                <span className="text-gray-500">Checked in</span>
                <span className="font-semibold text-emerald-700">{timeAgo(checkedInDate)}</span>
              </div>
            ) : null}
          </div>

          <p className="mt-4 text-xs text-gray-500 text-center">
            This ticket is saved on this device. You can open it without internet at the door.
          </p>
        </div>
      </div>
    </div>
  );
}
