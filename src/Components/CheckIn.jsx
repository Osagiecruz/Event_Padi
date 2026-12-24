import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Camera, CameraOff, CheckCircle2, QrCode, RotateCcw, ShieldAlert, XCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  subscribeEvents, subscribeOrganizerRegistrations, getRegistration, checkInRegistration,
  undoCheckInRegistration,
} from '../lib/api';
import { parseTicketPayload } from '../lib/ticketPass';
import { formatPrice, timeAgo } from '../lib/format';
import { Avatar, Button, Field, PageLoader } from './ui';

const TONE = {
  success: 'bg-emerald-50 border-emerald-200 text-emerald-800',
  info: 'bg-amber-50 border-amber-200 text-amber-800',
  error: 'bg-red-50 border-red-200 text-red-800',
};

export default function CheckIn() {
  const { user, profile } = useAuth();
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [registrations, setRegistrations] = useState([]);
  const [manual, setManual] = useState('');
  const [working, setWorking] = useState(false);
  const [result, setResult] = useState(null);
  const [cameraOn, setCameraOn] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [cameraSupported] = useState(
    () => typeof window !== 'undefined' && 'BarcodeDetector' in window && !!navigator.mediaDevices?.getUserMedia
  );

  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const busyRef = useRef(false);
  const scannedRef = useRef('');
  const decodeRef = useRef(null);

  const organizer = profile?.role === 'organizer' || profile?.role === 'admin';

  useEffect(() => {
    if (!user) return undefined;
    return subscribeEvents(
      (list) => {
        setEvents(list);
        setLoading(false);
      },
      undefined,
      user.uid
    );
  }, [user]);

  const hosted = useMemo(
    () =>
      events
        .filter((e) => e.createdBy && e.createdBy === user?.uid)
        .sort((a, b) => new Date(b.dateISO) - new Date(a.dateISO)),
    [events, user]
  );
  const eventIds = useMemo(() => hosted.map((e) => e.id), [hosted]);

  useEffect(
    () => subscribeOrganizerRegistrations(eventIds, setRegistrations),
    [eventIds.join(',')] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const stats = useMemo(() => {
    const out = { total: 0, checkedIn: 0, byEvent: {} };
    hosted.forEach((e) => {
      out.byEvent[e.id] = { title: e.title, total: 0, checkedIn: 0 };
    });
    registrations.forEach((r) => {
      out.total += 1;
      if (!out.byEvent[r.eventId]) out.byEvent[r.eventId] = { title: r.eventTitle || '', total: 0, checkedIn: 0 };
      out.byEvent[r.eventId].total += 1;
      if (r.checkedInAt) {
        out.checkedIn += 1;
        out.byEvent[r.eventId].checkedIn += 1;
      }
    });
    return out;
  }, [hosted, registrations]);

  const recent = useMemo(
    () =>
      registrations
        .filter((r) => r.checkedInAt)
        .sort((a, b) => b.checkedInAt.getTime() - a.checkedInAt.getTime())
        .slice(0, 10),
    [registrations]
  );

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOn(false);
  }, []);

  useEffect(() => () => {
    if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
  }, []);

  const handleDecode = useCallback(
    async (raw) => {
      const ticket = parseTicketPayload(raw);
      if (!ticket) {
        setResult({ tone: 'error', title: 'Not a valid ticket', message: 'This QR code is not an EventPadi ticket.' });
        return;
      }
      const event = hosted.find((e) => e.id === ticket.eventId);
      if (!event) {
        setResult({ tone: 'error', title: 'Wrong event', message: 'This ticket is for an event you do not host.' });
        return;
      }
      setWorking(true);
      try {
        const reg = await getRegistration(ticket.eventId, ticket.uid);
        if (!reg || reg.eventId !== ticket.eventId || reg.uid !== ticket.uid) {
          setResult({ tone: 'error', title: 'Ticket not found', message: `No registration found for ${event.title}.` });
          return;
        }
        if (String(reg.ticketCode || '') !== ticket.ticketCode) {
          setResult({
            tone: 'error',
            title: 'Ticket code is not valid',
            message: 'This code does not match the registration. Do not let this person in.',
            name: reg.userName || 'EventPadi user',
            photo: reg.userPhoto || '',
          });
          return;
        }
        const base = {
          name: reg.userName || 'EventPadi user',
          photo: reg.userPhoto || '',
          email: reg.userEmail || '',
          eventTitle: event.title || '',
          paid: reg.payment ? Number(reg.payment.amount) || 0 : 0,
        };
        if (reg.checkedInAt) {
          setResult({
            tone: 'info',
            title: 'Already checked in',
            message: `Checked in ${timeAgo(reg.checkedInAt)}. Do not let this person in again.`,
            eventId: ticket.eventId,
            uid: ticket.uid,
            canUndo: true,
            ...base,
          });
          return;
        }
        await checkInRegistration(ticket.eventId, ticket.uid, user.uid);
        setResult({
          tone: 'success',
          title: 'Checked in',
          message: reg.payment ? `Paid ticket · ${formatPrice(reg.payment.amount)}` : 'Free reservation',
          eventId: ticket.eventId,
          uid: ticket.uid,
          canUndo: true,
          ...base,
        });
      } catch (err) {
        setResult({
          tone: 'error',
          title: 'Could not check in',
          message:
            err?.code === 'permission-denied'
              ? 'You can only check in tickets for your own events.'
              : 'Check your connection and try again.',
        });
      } finally {
        setWorking(false);
      }
    },
    [hosted, user]
  );

  decodeRef.current = handleDecode;

  // Reverse a wrong check-in. The guest can then be scanned again.
  const undoCheckIn = async (eventId, uid, name = '') => {
    if (working || !eventId || !uid) return;
    setWorking(true);
    try {
      await undoCheckInRegistration(eventId, uid);
      setResult({
        tone: 'info',
        title: 'Check-in undone',
        message: `${name || 'This guest'} is no longer checked in. You can scan the ticket again.`,
      });
    } catch (err) {
      setResult({
        tone: 'error',
        title: 'Could not undo check-in',
        message:
          err?.code === 'permission-denied'
            ? 'You can only change check-ins for your own events.'
            : 'Check your connection and try again.',
      });
    } finally {
      setWorking(false);
    }
  };

  const startCamera = async () => {
    setCameraError('');
    if (!cameraSupported) {
      setCameraError('This browser cannot scan with the camera. Use the ticket text box below.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      streamRef.current = stream;
      scannedRef.current = '';
      setCameraOn(true);
    } catch {
      setCameraError('Camera access was blocked. Allow the camera or use the ticket text box below.');
    }
  };

  useEffect(() => {
    if (!cameraOn) return undefined;
    const video = videoRef.current;
    const stream = streamRef.current;
    if (!video || !stream) return undefined;
    video.srcObject = stream;
    video.play().catch(() => {});
    const detector = new window.BarcodeDetector({ formats: ['qr'] });
    let stopped = false;
    const timer = setInterval(async () => {
      if (stopped || busyRef.current || video.readyState < 2) return;
      try {
        const codes = await detector.detect(video);
        const text = codes?.[0]?.rawValue || '';
        if (!text || text === scannedRef.current) return;
        scannedRef.current = text;
        busyRef.current = true;
        await decodeRef.current?.(text);
        busyRef.current = false;
      } catch {
        // The frame was not clear. Try again on the next tick.
      }
    }, 350);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [cameraOn]);

  const submitManual = (e) => {
    e.preventDefault();
    if (!manual.trim() || working) return;
    handleDecode(manual);
  };

  if (loading) return <PageLoader label="Loading check-in..." />;

  if (!organizer) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-8">
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-7">
          <ShieldAlert className="w-7 h-7 text-purple-600 mb-3" />
          <h1 className="text-2xl font-extrabold text-gray-900 mb-2">Ticket check-in</h1>
          <p className="text-sm text-gray-600">
            This screen is for event organizers. Only the organizer of an event can check in its tickets.
          </p>
          <Link to="/profile" className="inline-block mt-4 bg-purple-600 hover:bg-purple-700 text-white px-5 py-2.5 rounded-xl font-semibold text-sm">
            Back to profile
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6">
      <Link to="/organizer" className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-purple-600 mb-4">
        <ArrowLeft className="w-4 h-4" /> Organizer dashboard
      </Link>

      <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-900 mb-1 flex items-center gap-2">
        <QrCode className="w-7 h-7 text-purple-600" /> Ticket check-in
      </h1>
      <p className="text-sm text-gray-500 mb-5">Scan a ticket QR code at the door, or type the ticket text.</p>

      {hosted.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 text-sm text-gray-500 mb-6">
          You have not created an event yet. Check-in works for tickets of your own events.
        </div>
      ) : null}

      {/* Scanner */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 mb-5">
        <div className="relative rounded-2xl overflow-hidden bg-[#0f0b24] aspect-video flex items-center justify-center">
          {cameraOn ? (
            <video ref={videoRef} className="w-full h-full object-cover" muted playsInline />
          ) : (
            <div className="text-center text-white/80 px-6">
              <QrCode className="w-12 h-12 mx-auto mb-2 opacity-80" />
              <p className="text-sm">Start the camera and point it at the ticket QR code.</p>
            </div>
          )}
          {cameraOn ? (
            <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
              <div className="w-52 h-52 border-4 border-white/90 rounded-3xl shadow-[0_0_0_9999px_rgba(15,11,36,0.35)]" />
            </div>
          ) : null}
        </div>

        {cameraError ? <p className="text-sm text-red-600 mt-3">{cameraError}</p> : null}

        <div className="flex flex-wrap gap-2 mt-4">
          {cameraOn ? (
            <Button title="Stop camera" icon={CameraOff} variant="outline" onClick={stopCamera} />
          ) : (
            <Button title="Start camera" icon={Camera} onClick={startCamera} />
          )}
          <Button
            title="Scan next ticket"
            icon={QrCode}
            variant="outline"
            onClick={() => {
              scannedRef.current = '';
              setResult(null);
            }}
          />
        </div>
        {!cameraSupported ? (
          <p className="text-xs text-gray-500 mt-3">
            Camera scanning needs a browser with QR support (Chrome or Edge). The text box below works in every browser.
          </p>
        ) : null}
      </div>

      {/* Result */}
      {result ? (
        <div className={`rounded-2xl border p-4 mb-5 ${TONE[result.tone] || TONE.error}`}>
          <div className="flex items-start gap-3">
            {result.tone === 'error' ? (
              <XCircle className="w-6 h-6 flex-shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="w-6 h-6 flex-shrink-0 mt-0.5" />
            )}
            <div className="flex-1 min-w-0">
              <p className="font-extrabold">{result.title}</p>
              <p className="text-sm mt-0.5">{result.message}</p>
              {result.name ? (
                <div className="flex items-center gap-3 mt-3">
                  <Avatar name={result.name} src={result.photo} size="sm" />
                  <div className="min-w-0">
                    <p className="text-sm font-bold truncate">{result.name}</p>
                    <p className="text-xs opacity-80 truncate">
                      {result.eventTitle}
                      {result.email ? ` · ${result.email}` : ''}
                    </p>
                  </div>
                </div>
              ) : null}
              {result.canUndo && result.eventId && result.uid ? (
                <button
                  type="button"
                  onClick={() => undoCheckIn(result.eventId, result.uid, result.name)}
                  disabled={working}
                  className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/80 border border-current text-xs font-semibold hover:bg-white disabled:opacity-60"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> {working ? 'Undoing...' : 'Undo check-in'}
                </button>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {/* Manual entry */}
      <form onSubmit={submitManual} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 mb-6">
        <h2 className="text-lg font-bold text-gray-900 mb-1">Type the ticket text</h2>
        <p className="text-xs text-gray-500 mb-3">
          The ticket text starts with <span className="font-mono">ep1|</span> and sits under the QR code in the ticket.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 sm:items-end">
          <div className="flex-1">
            <Field
              placeholder="ep1|eventId|uid|code"
              value={manual}
              onChange={(e) => setManual(e.target.value)}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
            />
          </div>
          <Button type="submit" title={working ? 'Checking...' : 'Check in ticket'} loading={working} disabled={!manual.trim()} />
        </div>
      </form>

      {/* Live counts */}
      <div className="grid grid-cols-3 gap-3 mb-5">
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 text-center">
          <p className="text-2xl font-extrabold text-gray-900">{stats.total}</p>
          <p className="text-xs text-gray-500 mt-1">Registrations</p>
        </div>
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 text-center">
          <p className="text-2xl font-extrabold text-emerald-600">{stats.checkedIn}</p>
          <p className="text-xs text-gray-500 mt-1">Checked in</p>
        </div>
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 text-center">
          <p className="text-2xl font-extrabold text-purple-700">{Math.max(stats.total - stats.checkedIn, 0)}</p>
          <p className="text-xs text-gray-500 mt-1">Still to arrive</p>
        </div>
      </div>

      {hosted.length > 1 ? (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 mb-5">
          <p className="text-xs font-bold uppercase tracking-wide text-gray-400 mb-2">By event</p>
          <div className="divide-y divide-gray-50">
            {hosted.map((e) => {
              const s = stats.byEvent[e.id] || { total: 0, checkedIn: 0 };
              return (
                <div key={e.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span className="text-gray-800 font-semibold truncate">{e.title}</span>
                  <span className="text-gray-500 flex-shrink-0">{s.checkedIn} of {s.total} checked in</span>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
        <h2 className="text-lg font-bold text-gray-900 mb-3">Recent check-ins</h2>
        {recent.length === 0 ? (
          <p className="text-sm text-gray-500">No one has checked in yet.</p>
        ) : (
          <div className="divide-y divide-gray-100">
            {recent.map((r) => (
              <div key={r.id} className="flex items-center gap-3 py-2.5">
                <Avatar name={r.userName || 'U'} src={r.userPhoto} size="sm" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-gray-900 truncate">{r.userName || 'EventPadi user'}</p>
                  <p className="text-xs text-gray-500 truncate">
                    {r.eventTitle}
                    {r.payment ? ` · Paid ${formatPrice(r.payment.amount)}` : ''}
                  </p>
                </div>
                <span className="text-xs text-gray-400 flex-shrink-0">{r.checkedInAt ? timeAgo(r.checkedInAt) : ''}</span>
                <button
                  type="button"
                  onClick={() => undoCheckIn(r.eventId, r.uid, r.userName)}
                  disabled={working}
                  className="text-xs font-semibold text-purple-700 hover:text-purple-900 border border-purple-200 hover:bg-purple-50 px-2.5 py-1 rounded-lg flex-shrink-0 disabled:opacity-60"
                >
                  Undo
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
