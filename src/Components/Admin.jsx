import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, CalendarDays, BadgeCheck, Check, X, ExternalLink, Clock } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  subscribePendingEvents, subscribePendingOrganizers, adminReviewEvent, adminReviewOrganizer,
  isAdminProfile, eventLocation, EVENT_STATUS_LABEL, ORGANIZER_STATUS_LABEL,
} from '../lib/api';
import { formatDateLong, formatPrice, timeAgo } from '../lib/format';
import { openPrivateDoc, isPrivateDoc } from '../lib/upload';
import { coverFor } from '../lib/catalog';
import { Avatar, Notice, PageLoader } from './ui';

export default function Admin() {
  const { user, profile } = useAuth();
  const [events, setEvents] = useState([]);
  const [organizers, setOrganizers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notes, setNotes] = useState({});
  const [busyId, setBusyId] = useState('');
  const [notice, setNotice] = useState({ type: 'success', message: '' });
  const admin = isAdminProfile(profile);

  const openDoc = async (e, reference) => {
    if (!isPrivateDoc(reference)) return;
    e.preventDefault();
    const win = window.open('about:blank', '_blank');
    try {
      const token = await user.getIdToken();
      const url = await openPrivateDoc(token, reference);
      if (win) win.location = url;
      else window.location.href = url;
    } catch (err) {
      if (win) win.close();
      setNotice({ type: 'error', message: err?.message || 'Could not open the document. Allow pop-ups and try again.' });
    }
  };

  useEffect(() => {
    if (!admin) {
      setLoading(false);
      return undefined;
    }
    const a = subscribePendingEvents((list) => {
      setEvents(list);
      setLoading(false);
    });
    const b = subscribePendingOrganizers((list) => {
      setOrganizers(list);
      setLoading(false);
    });
    return () => {
      a();
      b();
    };
  }, [admin]);

  const reviewEvent = async (eventId, approve) => {
    setBusyId(eventId);
    setNotice({ type: 'success', message: '' });
    try {
      await adminReviewEvent(eventId, user.uid, approve, (notes[eventId] || '').trim());
      setNotice({ type: 'success', message: approve ? 'Event published.' : 'Event rejected. The organizer can see your note.' });
    } catch {
      setNotice({ type: 'error', message: 'Could not review the event. Check the Firestore rules and try again.' });
    } finally {
      setBusyId('');
    }
  };

  const reviewOrganizer = async (uid, approve) => {
    setBusyId(uid);
    setNotice({ type: 'success', message: '' });
    try {
      await adminReviewOrganizer(uid, user.uid, approve, (notes[uid] || '').trim());
      setNotice({ type: 'success', message: approve ? 'Organizer verified.' : 'Organizer rejected. They can apply again.' });
    } catch {
      setNotice({ type: 'error', message: 'Could not review the organizer. Check the Firestore rules and try again.' });
    } finally {
      setBusyId('');
    }
  };

  if (loading) return <PageLoader label="Loading review queue..." />;

  if (!admin) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-8">
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-7">
          <ShieldCheck className="w-7 h-7 text-purple-600 mb-3" />
          <h1 className="text-2xl font-extrabold text-gray-900 mb-2">Admin review</h1>
          <p className="text-sm text-gray-600">
            Only EventPadi admins can open this page. To make an account an admin, open the Firestore console, go to the
            <span className="font-semibold"> users </span> collection, open that user's document, and set <code className="px-1 bg-gray-100 rounded">role</code> to
            <code className="px-1 bg-gray-100 rounded">admin</code>.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <h1 className="text-3xl font-extrabold text-gray-900">Admin review</h1>
      <p className="text-gray-500 text-sm mt-1 mb-6">Approve organizer verifications and events before they go live.</p>
      <Notice type={notice.type} message={notice.message} onClose={() => setNotice({ type: 'success', message: '' })} />

      <section className="mb-10">
        <h2 className="text-xl font-extrabold text-gray-900 flex items-center gap-2 mb-4">
          <BadgeCheck className="w-5 h-5 text-purple-600" /> Organizer verifications
          <span className="text-xs font-bold bg-purple-100 text-purple-700 px-2 py-0.5 rounded-full">{organizers.length}</span>
        </h2>
        {organizers.length === 0 ? (
          <div className="bg-white rounded-2xl border border-gray-100 p-5 text-sm text-gray-500">No organizer is waiting for verification.</div>
        ) : (
          organizers.map((o) => {
            const v = o.verification || {};
            const busy = busyId === o.uid;
            return (
              <div key={o.uid} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 mb-4">
                <div className="flex items-center gap-3 mb-4">
                  <Avatar name={o.displayName || o.email || 'U'} src={o.photoURL} />
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-gray-900">{o.displayName || 'EventPadi user'}</p>
                    <p className="text-xs text-gray-500 truncate">{o.email} · {ORGANIZER_STATUS_LABEL[o.organizerStatus] || o.organizerStatus}</p>
                  </div>
                  <span className="text-xs text-gray-400">{v.submittedAt ? timeAgo(new Date(v.submittedAt)) : ''}</span>
                </div>
                <dl className="grid sm:grid-cols-2 gap-3 text-sm">
                  <Detail label="Legal name" value={v.legalName} />
                  <Detail label="Phone" value={v.phone} />
                  <Detail label="ID type" value={v.idType} />
                  <Detail label="ID number" value={v.idNumber} />
                  <Detail label="Organization / brand" value={v.organizationName || '—'} />
                  <Detail
                    label="ID document"
                    value={
                      v.idDocumentUrl ? (
                        <DocLink value={v.idDocumentUrl} label="Open document" onOpen={(e) => openDoc(e, v.idDocumentUrl)} />
                      ) : (
                        'Not provided'
                      )
                    }
                  />
                  <div className="sm:col-span-2">
                    <dt className="text-xs font-semibold uppercase tracking-wide text-gray-400">Liveness photos</dt>
                    <dd className="text-gray-700 mt-1">
                      {Array.isArray(v.livenessUrls) && v.livenessUrls.length ? (
                        <div className="flex flex-wrap gap-2">
                          {v.livenessUrls.map((url, i) => (
                            <DocLink key={url} value={url} label={`Liveness photo ${i + 1}`} onOpen={(e) => openDoc(e, url)} />
                          ))}
                        </div>
                      ) : 'Not provided'}
                    </dd>
                    {v.check ? (
                      <p className="text-xs text-gray-500 mt-1.5">
                        Server check passed. Face match score: {v.check.faceDistance ?? '—'} (lower is closer). Checked {v.check.checkedAt ? timeAgo(new Date(v.check.checkedAt)) : ''}.
                      </p>
                    ) : null}
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-xs font-semibold uppercase tracking-wide text-gray-400">Event evidence</dt>
                    <dd className="text-gray-700 mt-1 whitespace-pre-line">{v.eventEvidence || '—'}</dd>
                    {v.eventEvidenceUrl ? (
                      <DocLink value={v.eventEvidenceUrl} label="Open evidence file" className="text-sm mt-2" onOpen={(e) => openDoc(e, v.eventEvidenceUrl)} />
                    ) : null}
                  </div>
                </dl>
                <div className="flex flex-col sm:flex-row gap-2 mt-4">
                  <input
                    value={notes[o.uid] || ''}
                    onChange={(e) => setNotes((p) => ({ ...p, [o.uid]: e.target.value }))}
                    placeholder="Note for the applicant (shown if you reject)"
                    className="flex-1 px-3.5 py-2.5 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                  <div className="flex gap-2">
                    <button
                      onClick={() => reviewOrganizer(o.uid, true)}
                      disabled={busy}
                      className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white px-4 py-2.5 rounded-xl text-sm font-semibold"
                    >
                      <Check className="w-4 h-4" /> Verify
                    </button>
                    <button
                      onClick={() => reviewOrganizer(o.uid, false)}
                      disabled={busy}
                      className="inline-flex items-center gap-1.5 border border-red-300 text-red-600 hover:bg-red-50 disabled:opacity-60 px-4 py-2.5 rounded-xl text-sm font-semibold"
                    >
                      <X className="w-4 h-4" /> Reject
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </section>

      <section>
        <h2 className="text-xl font-extrabold text-gray-900 flex items-center gap-2 mb-4">
          <CalendarDays className="w-5 h-5 text-purple-600" /> Events waiting for review
          <span className="text-xs font-bold bg-purple-100 text-purple-700 px-2 py-0.5 rounded-full">{events.length}</span>
        </h2>
        {events.length === 0 ? (
          <div className="bg-white rounded-2xl border border-gray-100 p-5 text-sm text-gray-500">No event is waiting for review.</div>
        ) : (
          events.map((ev) => {
            const busy = busyId === ev.id;
            return (
              <div key={ev.id} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 mb-4">
                <div className="flex flex-wrap items-start gap-4">
                  <img
                    src={ev.coverImage || ev.media?.find((m) => m.type === 'image')?.url || coverFor(ev.category)}
                    alt={ev.title}
                    className="w-16 h-14 rounded-2xl object-cover bg-gray-100 flex-shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <h3 className="font-bold text-gray-900">{ev.title}</h3>
                    <p className="text-xs text-gray-500 mt-1">
                      {ev.category} · {formatDateLong(ev.dateISO)} · {ev.time || 'Time not set'} · {formatPrice(ev.price)}
                    </p>
                    <p className="text-xs text-gray-500">{eventLocation(ev)}</p>
                    <p className="text-xs text-gray-500 mt-1">
                      Organizer: {ev.organizers?.[0]?.name || 'Unknown'} · {EVENT_STATUS_LABEL[ev.status] || ev.status}
                    </p>
                  </div>
                  <Link to={`/event-details/${ev.id}`} className="text-sm font-semibold text-purple-600 hover:text-purple-700 inline-flex items-center gap-1">
                    Open page <ExternalLink className="w-3.5 h-3.5" />
                  </Link>
                </div>
                {ev.description ? <p className="text-sm text-gray-700 mt-3 whitespace-pre-line">{ev.description}</p> : null}
                {ev.media?.length ? (
                  <div className="flex gap-2 overflow-x-auto mt-3">
                    {ev.media.map((m, i) => (
                      <div key={`${m.url}-${i}`} className={`w-28 h-20 rounded-lg overflow-hidden border border-gray-100 flex-shrink-0 p-1 ${m.type === 'video' ? 'bg-black' : 'bg-[#0f0b24]'}`}>
                        {m.type === 'video' ? (
                          <video src={m.url} className="w-full h-full object-contain" muted playsInline preload="metadata" />
                        ) : (
                          <img src={m.url} alt="Event media" className="w-full h-full object-contain" />
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-gray-400 mt-3 flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> No photos or videos added.</p>
                )}
                <div className="flex flex-col sm:flex-row gap-2 mt-4">
                  <input
                    value={notes[ev.id] || ''}
                    onChange={(e) => setNotes((p) => ({ ...p, [ev.id]: e.target.value }))}
                    placeholder="Note for the organizer (shown if you reject)"
                    className="flex-1 px-3.5 py-2.5 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                  <div className="flex gap-2">
                    <button
                      onClick={() => reviewEvent(ev.id, true)}
                      disabled={busy}
                      className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white px-4 py-2.5 rounded-xl text-sm font-semibold"
                    >
                      <Check className="w-4 h-4" /> Approve & publish
                    </button>
                    <button
                      onClick={() => reviewEvent(ev.id, false)}
                      disabled={busy}
                      className="inline-flex items-center gap-1.5 border border-red-300 text-red-600 hover:bg-red-50 disabled:opacity-60 px-4 py-2.5 rounded-xl text-sm font-semibold"
                    >
                      <X className="w-4 h-4" /> Reject
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </section>
    </div>
  );
}

function DocLink({ value, label, onOpen, className = '' }) {
  const privateDoc = isPrivateDoc(value);
  return (
    <a
      href={privateDoc ? '#' : value}
      target={privateDoc ? undefined : '_blank'}
      rel="noreferrer"
      onClick={privateDoc ? onOpen : undefined}
      className={`text-purple-600 font-semibold inline-flex items-center gap-1 ${className}`}
    >
      {label} <ExternalLink className="w-3.5 h-3.5" />
    </a>
  );
}

function Detail({ label, value }) {
  return (
    <div>
      <dt className="text-xs font-semibold uppercase tracking-wide text-gray-400">{label}</dt>
      <dd className="text-gray-800 mt-0.5 break-words">{value || '—'}</dd>
    </div>
  );
}
