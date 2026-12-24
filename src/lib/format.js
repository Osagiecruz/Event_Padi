export function initials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return (parts[0][0] + (parts[1] ? parts[1][0] : '')).toUpperCase();
}

export function formatDate(value, opts) {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-GB', opts || { day: 'numeric', month: 'short', year: 'numeric' });
}

export function formatDateLong(value) {
  return formatDate(value, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });
}

export function formatTime(date) {
  if (!date) return '';
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function formatPrice(price) {
  const n = Number(price);
  if (!n) return 'Free';
  return '₦' + n.toLocaleString('en-NG');
}

export function timeAgo(value) {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return formatDate(date);
}

export function toDate(value) {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof value?.toDate === 'function') return value.toDate();
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

// Calendar and map helpers shared by the web app and the mobile app.
function parseClock(text) {
  const m = String(text || '').trim().match(/^(\d{1,2})(?::(\d{2}))?\s*([ap]m)?$/i);
  if (!m) return null;
  let h = Number(m[1]);
  const min = m[2] ? Number(m[2]) : 0;
  const ampm = (m[3] || '').toLowerCase();
  if (min > 59) return null;
  if (ampm) {
    if (h < 1 || h > 12) return null;
    if (ampm === 'pm' && h !== 12) h += 12;
    if (ampm === 'am' && h === 12) h = 0;
  } else if (h > 23) {
    return null;
  }
  return { h, min };
}

// Uses the event's own time range, for example "5:00 PM - 11:00 PM".
// Falls back to a 2-hour window when the time cannot be read.
export function calendarRange(event) {
  const base = new Date(event?.dateISO || '');
  if (Number.isNaN(base.getTime())) return null;
  const fallback = () => ({ start: base, end: new Date(base.getTime() + 2 * 60 * 60 * 1000) });
  const raw = String(event?.time || '').trim();
  if (!raw) return fallback();
  const parts = raw.match(/^([^-–—]+?)\s*(?:-|–|—|\bto\b)\s*([^-–—]+?)$/i);
  const startClock = parseClock(parts ? parts[1] : raw);
  if (!startClock) return fallback();
  const start = new Date(base);
  start.setHours(startClock.h, startClock.min, 0, 0);
  const endClock = parts ? parseClock(parts[2]) : null;
  if (!endClock) return { start, end: new Date(start.getTime() + 2 * 60 * 60 * 1000) };
  const end = new Date(start);
  end.setHours(endClock.h, endClock.min, 0, 0);
  if (end.getTime() <= start.getTime()) end.setDate(end.getDate() + 1);
  return { start, end };
}

function icsDate(date) {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

function escapeIcs(text = '') {
  return String(text)
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

export function googleCalendarUrl(event, location = '') {
  const range = calendarRange(event);
  if (!range) return '';
  const dates = `${icsDate(range.start)}/${icsDate(range.end)}`;
  const details = `${event.description || ''}\n\nFound on EventPadi`.trim();
  return (
    'https://calendar.google.com/calendar/render?action=TEMPLATE' +
    `&text=${encodeURIComponent(event.title || 'EventPadi event')}` +
    `&dates=${encodeURIComponent(dates)}` +
    `&details=${encodeURIComponent(details)}` +
    `&location=${encodeURIComponent(location || '')}`
  );
}

export function calendarFile(event, location = '') {
  const range = calendarRange(event);
  if (!range) return '';
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//EventPadi//Events//EN',
    'BEGIN:VEVENT',
    `UID:${event.id || Date.now()}@eventpadi`,
    `DTSTAMP:${icsDate(new Date())}`,
    `DTSTART:${icsDate(range.start)}`,
    `DTEND:${icsDate(range.end)}`,
    `SUMMARY:${escapeIcs(event.title || 'EventPadi event')}`,
    `LOCATION:${escapeIcs(location)}`,
    `DESCRIPTION:${escapeIcs(`${event.description || ''}\n\nFound on EventPadi`.trim())}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}

export function mapsUrl(event, location = '') {
  if (!event || event.isOnline) return '';
  const query = location || [event.venue, event.city].filter(Boolean).join(', ');
  if (!query) return '';
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}
