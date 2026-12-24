// Device storage for the chat encryption key (mobile).
// The private key stays on this device. It is never sent to Firestore.

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';

const DEVICE_KEY = 'eventpadi_chat_device_v1';

export function getRandomBytes(length) {
  return Crypto.getRandomBytes(length);
}

export async function loadChatDevice() {
  try {
    const raw = await AsyncStorage.getItem(DEVICE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function saveChatDevice(device) {
  try {
    await AsyncStorage.setItem(DEVICE_KEY, JSON.stringify(device));
  } catch {
    // Storage can be full or blocked. The key lives in memory for this visit.
  }
}
