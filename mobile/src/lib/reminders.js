// Event reminders shared by the web app and the mobile app.
// Reminders are sent 1 day and 1 hour before an event starts.
import { calendarRange, formatDateLong } from './format';

export const REMINDER_OFFSETS = [
  { key: 'day', ms: 24 * 60 * 60 * 1000, label: '1 day before' },
  { key: 'hour', ms: 60 * 60 * 1000, label: '1 hour before' },
];

export function reminderId(eventId, key) {
  return `${eventId}__${key}`;
}

// Reminders for events the user saved or is going to. Events that already
// started are skipped. `triggerAt` is the time to send the reminder.
export function buildReminders(events = [], { savedIds = [], goingIds = [], now = new Date() } = {}) {
  const wanted = new Set([...(savedIds || []), ...(goingIds || [])]);
  const current = now instanceof Date ? now : new Date(now);
  const reminders = [];
  (events || []).forEach((event) => {
    if (!event || !wanted.has(event.id)) return;
    if (event.status && event.status !== 'published') return;
    const range = calendarRange(event);
    if (!range || range.start.getTime() <= current.getTime()) return;
    const place = event.isOnline
      ? 'Online'
      : [event.venue, event.city].filter(Boolean).join(', ');
    const when = `${formatDateLong(event.dateISO)}${event.time ? ` at ${event.time}` : ''}${place ? ` · ${place}` : ''}`;
    REMINDER_OFFSETS.forEach(({ key, ms, label }) => {
      const triggerAt = new Date(range.start.getTime() - ms);
      reminders.push({
        id: reminderId(event.id, key),
        eventId: event.id,
        eventTitle: event.title || 'EventPadi event',
        title: key === 'day'
          ? `Tomorrow: ${event.title || 'Your event'}`
          : `Starting soon: ${event.title || 'Your event'}`,
        body: when,
        label,
        triggerAt,
      });
    });
  });
  return reminders.sort((a, b) => a.triggerAt.getTime() - b.triggerAt.getTime());
}

// Reminders whose time has come, was not shown yet, and is not too old.
// The short window stops old reminders from popping up on a later visit.
export function dueReminders(reminders = [], { now = new Date(), fired = [], graceMs = 30 * 60 * 1000 } = {}) {
  const done = new Set(fired || []);
  const current = now instanceof Date ? now : new Date(now);
  return (reminders || []).filter((r) => {
    if (done.has(r.id)) return false;
    const late = current.getTime() - r.triggerAt.getTime();
    return late >= 0 && late <= graceMs;
  });
}
