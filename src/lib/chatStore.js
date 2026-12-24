// Device storage for the chat encryption key (web).
// The private key stays on this device. It is never sent to Firestore.

const DEVICE_KEY = 'eventpadi_chat_device_v1';

export function getRandomBytes(length) {
  const bytes = new Uint8Array(length);
  const cryptoObj = typeof globalThis !== 'undefined' ? globalThis.crypto : null;
  if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
    cryptoObj.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  return bytes;
}

export async function loadChatDevice() {
  try {
    const raw = localStorage.getItem(DEVICE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function saveChatDevice(device) {
  try {
    localStorage.setItem(DEVICE_KEY, JSON.stringify(device));
  } catch {
    // Storage can be full or blocked. The key lives in memory for this visit.
  }
}
