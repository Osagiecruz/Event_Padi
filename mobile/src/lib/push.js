// Phone push for new chat messages.
// The device saves its Firebase messaging token on the user profile.
// The server function /api/chat-push sends a push to these tokens.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { deleteField, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { Platform } from 'react-native';
import { db } from './firebase';

const DEVICE_KEY = 'eventpadi_push_device';
const ASKED_KEY = 'eventpadi_push_asked';
export const CHAT_CHANNEL_ID = 'chat-messages';

// Android needs a channel for chat pushes. Make it now so a push that
// arrives later uses the right sound and importance.
export async function ensureChatChannel() {
  if (Platform.OS !== 'android') return;
  try {
    await Notifications.setNotificationChannelAsync(CHAT_CHANNEL_ID, {
      name: 'Chat messages',
      importance: Notifications.AndroidImportance.HIGH,
      sound: 'default',
    });
  } catch {
    // The default channel still works.
  }
}

async function deviceId() {
  let id = null;
  try {
    id = await AsyncStorage.getItem(DEVICE_KEY);
  } catch {
    id = null;
  }
  if (!id) {
    id = `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
    try {
      await AsyncStorage.setItem(DEVICE_KEY, id);
    } catch {
      // A new id each launch still works, but makes extra old entries.
    }
  }
  return id;
}

// Ask for notification permission (once), get the phone push token and save it
// on the user profile. Safe to call on every sign in. Returns true when saved.
export async function registerPushToken(uid) {
  if (!uid) return false;
  try {
    await ensureChatChannel();
    let perms = await Notifications.getPermissionsAsync();
    if (!perms.granted) {
      const asked = await AsyncStorage.getItem(ASKED_KEY).catch(() => null);
      if (perms.canAskAgain && asked !== '1') {
        await AsyncStorage.setItem(ASKED_KEY, '1').catch(() => {});
        perms = await Notifications.requestPermissionsAsync();
      }
    }
    if (!perms.granted) return false;

    // Native device token (FCM on Android). Needs google-services.json in the APK.
    const result = await Notifications.getDevicePushTokenAsync();
    const token = typeof result?.data === 'string' ? result.data : '';
    if (!token) return false;

    const id = await deviceId();
    await updateDoc(doc(db, 'users', uid), {
      [`pushTokens.${id}`]: {
        token,
        platform: Platform.OS,
        updatedAt: serverTimestamp(),
      },
    });
    return true;
  } catch {
    // No push setup (for example a build without google-services.json) or offline.
    return false;
  }
}

// Remove this device's token when the user signs out.
export async function removePushToken(uid) {
  if (!uid) return;
  try {
    const id = await deviceId();
    await updateDoc(doc(db, 'users', uid), { [`pushTokens.${id}`]: deleteField() });
  } catch {
    // Sign out still works.
  }
}
