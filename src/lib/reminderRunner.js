// Browser reminders for saved and RSVP events.
// The browser can show a notification only while the EventPadi tab is open.
import { buildReminders, dueReminders } from './reminders';

const ENABLED_KEY = 'eventpadi_reminders_on';
const FIRED_KEY = 'eventpadi_reminders_fired';

export function browserRemindersSupported() {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function remindersAreOn() {
  if (!browserRemindersSupported()) return false;
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return false;
  try {
    return localStorage.getItem(ENABLED_KEY) === '1';
  } catch {
    return false;
  }
}

export function remindersBlocked() {
  if (!browserRemindersSupported()) return true;
  try {
    return Notification.permission === 'denied';
  } catch {
    return false;
  }
}

// Ask the browser for permission. Call this from a tap or click.
export async function enableReminders() {
  if (!browserRemindersSupported()) {
    return { ok: false, message: 'This browser cannot show reminders.' };
  }
  let permission = Notification.permission;
  if (permission === 'default') {
    try {
      permission = await Notification.requestPermission();
    } catch {
      permission = 'denied';
    }
  }
  if (permission !== 'granted') {
    return { ok: false, message: 'Allow notifications in your browser settings to get reminders.' };
  }
  try {
    localStorage.setItem(ENABLED_KEY, '1');
  } catch {
    // The setting is still on for this tab.
  }
  return { ok: true, message: 'Reminders are on. We will remind you 1 day and 1 hour before.' };
}

export function disableReminders() {
  try {
    localStorage.removeItem(ENABLED_KEY);
  } catch {
    // Nothing else to do.
  }
}

function readFired() {
  try {
    const raw = JSON.parse(localStorage.getItem(FIRED_KEY) || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function saveFired(ids) {
  try {
    localStorage.setItem(FIRED_KEY, JSON.stringify(ids.slice(-100)));
  } catch {
    // Ignore storage limits.
  }
}

// Show browser notifications for reminders whose time has come.
// Returns the number of reminders shown.
export function showDueReminders(events = [], profile = null) {
  if (!remindersAreOn()) return 0;
  const reminders = buildReminders(events, {
    savedIds: profile?.favoriteEventIds || [],
    goingIds: profile?.rsvpEventIds || [],
  });
  const fired = readFired();
  const due = dueReminders(reminders, { fired });
  if (!due.length) return 0;
  due.forEach((reminder) => {
    try {
      const note = new Notification(reminder.title, {
        body: reminder.body,
        tag: reminder.id,
        icon: '/favicon.ico',
      });
      note.onclick = () => {
        window.focus();
        window.location.assign(`/event-details/${reminder.eventId}`);
      };
    } catch {
      // The browser may block notifications even after permission is granted.
    }
  });
  saveFired([...fired, ...due.map((r) => r.id)]);
  return due.length;
}
