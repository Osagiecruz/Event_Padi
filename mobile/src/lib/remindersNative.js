// Phone reminders for saved and RSVP events.
// Reminders are local notifications, so they fire even when the app is closed.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { buildReminders } from './reminders';

const ENABLED_KEY = 'eventpadi_reminders_on';
const SCHEDULED_KEY = 'eventpadi_reminder_ids';
const CHANNEL_ID = 'event-reminders';

// Show reminders as banners while the app is open.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

async function ensureChannel() {
  if (Platform.OS !== 'android') return;
  try {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: 'Event reminders',
      importance: Notifications.AndroidImportance.HIGH,
    });
  } catch {
    // The default channel still works.
  }
}

export async function remindersAreOn() {
  try {
    const flag = await AsyncStorage.getItem(ENABLED_KEY);
    if (flag !== '1') return false;
    const perms = await Notifications.getPermissionsAsync();
    return Boolean(perms.granted);
  } catch {
    return false;
  }
}

// Ask for notification permission. Call this from a tap.
export async function enableReminders() {
  try {
    await ensureChannel();
    let perms = await Notifications.getPermissionsAsync();
    if (!perms.granted) perms = await Notifications.requestPermissionsAsync();
    if (!perms.granted) {
      return {
        ok: false,
        message: 'Allow notifications for EventPadi in your phone settings to get reminders.',
      };
    }
    await AsyncStorage.setItem(ENABLED_KEY, '1');
    return { ok: true, message: 'Reminders are on. We will remind you 1 day and 1 hour before.' };
  } catch {
    return { ok: false, message: 'Could not turn on reminders on this device.' };
  }
}

async function cancelScheduled() {
  try {
    const raw = await AsyncStorage.getItem(SCHEDULED_KEY);
    const ids = JSON.parse(raw || '[]');
    await Promise.all(
      (Array.isArray(ids) ? ids : []).map((id) =>
        Notifications.cancelScheduledNotificationAsync(id).catch(() => {})
      )
    );
    await AsyncStorage.removeItem(SCHEDULED_KEY);
  } catch {
    // Nothing to cancel.
  }
}

export async function disableReminders() {
  try {
    await AsyncStorage.setItem(ENABLED_KEY, '0');
  } catch {
    // Ignore storage errors.
  }
  await cancelScheduled();
}

// Make the phone's scheduled reminders match the saved and RSVP lists.
// Returns the number of reminders now scheduled.
export async function syncEventReminders(events = [], profile = null) {
  try {
    if ((await AsyncStorage.getItem(ENABLED_KEY)) !== '1') return 0;
    const perms = await Notifications.getPermissionsAsync();
    if (!perms.granted) return 0;
    await ensureChannel();

    const now = new Date();
    const reminders = buildReminders(events, {
      savedIds: profile?.favoriteEventIds || [],
      goingIds: profile?.rsvpEventIds || [],
      now,
    }).filter((r) => r.triggerAt.getTime() > now.getTime());

    await cancelScheduled();
    const ids = [];
    for (const reminder of reminders) {
      try {
        const id = await Notifications.scheduleNotificationAsync({
          content: {
            title: reminder.title,
            body: reminder.body,
            data: { eventId: reminder.eventId },
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: reminder.triggerAt,
            channelId: CHANNEL_ID,
          },
        });
        ids.push(id);
      } catch {
        // Skip this reminder and keep the rest.
      }
    }
    if (ids.length) await AsyncStorage.setItem(SCHEDULED_KEY, JSON.stringify(ids));
    return ids.length;
  } catch {
    return 0;
  }
}
