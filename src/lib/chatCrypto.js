// End-to-end encryption for direct chats.
// Each device makes an X25519 key pair. The public key is saved on the user
// profile. The private key stays on the device (see chatStore.js).
// A message is locked with a random key (XSalsa20-Poly1305). That key is
// sealed for every device of both people in the chat (sealed box).
// Firestore only holds locked text, so the server cannot read the messages.

import nacl from 'tweetnacl';
import { getRandomBytes, loadChatDevice, saveChatDevice } from './chatStore';

export const ENCRYPTED_TEXT = 'encrypted';
export const ENCRYPTION_ALG = 'x25519-xsalsa20-poly1305';
export const MAX_MESSAGE_LENGTH = 1200;

// Use the device random source for all tweetnacl random values.
nacl.setPRNG((x, n) => {
  const bytes = getRandomBytes(n);
  for (let i = 0; i < n; i += 1) x[i] = bytes[i];
});

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function toBase64(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    out += B64[b0 >> 2];
    out += B64[((b0 & 3) << 4) | (b1 >> 4)];
    out += i + 1 < bytes.length ? B64[((b1 & 15) << 2) | (b2 >> 6)] : '=';
    out += i + 2 < bytes.length ? B64[b2 & 63] : '=';
  }
  return out;
}

export function fromBase64(text) {
  const clean = String(text || '').replace(/[^A-Za-z0-9+/]/g, '');
  const out = [];
  for (let i = 0; i < clean.length; i += 4) {
    const n0 = B64.indexOf(clean[i]);
    const n1 = B64.indexOf(clean[i + 1]);
    const n2 = clean[i + 2] ? B64.indexOf(clean[i + 2]) : -1;
    const n3 = clean[i + 3] ? B64.indexOf(clean[i + 3]) : -1;
    if (n0 < 0 || n1 < 0) break;
    out.push((n0 << 2) | (n1 >> 4));
    if (n2 >= 0) out.push(((n1 & 15) << 4) | (n2 >> 2));
    if (n2 >= 0 && n3 >= 0) out.push(((n2 & 3) << 6) | n3);
  }
  return new Uint8Array(out);
}

function utf8ToBytes(text) {
  const out = [];
  for (let i = 0; i < text.length; i += 1) {
    let code = text.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff && i + 1 < text.length) {
      const next = text.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        code = 0x10000 + ((code - 0xd800) << 10) + (next - 0xdc00);
        i += 1;
      }
    }
    if (code < 0x80) out.push(code);
    else if (code < 0x800) out.push(0xc0 | (code >> 6), 0x80 | (code & 63));
    else if (code < 0x10000) {
      out.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 63), 0x80 | (code & 63));
    } else {
      out.push(
        0xf0 | (code >> 18),
        0x80 | ((code >> 12) & 63),
        0x80 | ((code >> 6) & 63),
        0x80 | (code & 63)
      );
    }
  }
  return new Uint8Array(out);
}

function utf8FromBytes(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    const b0 = bytes[i];
    if (b0 < 0x80) {
      out += String.fromCharCode(b0);
    } else if (b0 >= 0xc0 && b0 < 0xe0 && i + 1 < bytes.length) {
      out += String.fromCharCode(((b0 & 31) << 6) | (bytes[i + 1] & 63));
      i += 1;
    } else if (b0 >= 0xe0 && b0 < 0xf0 && i + 2 < bytes.length) {
      out += String.fromCharCode(
        ((b0 & 15) << 12) | ((bytes[i + 1] & 63) << 6) | (bytes[i + 2] & 63)
      );
      i += 2;
    } else if (b0 >= 0xf0 && i + 3 < bytes.length) {
      const code =
        ((b0 & 7) << 18) |
        ((bytes[i + 1] & 63) << 12) |
        ((bytes[i + 2] & 63) << 6) |
        (bytes[i + 3] & 63);
      const rest = code - 0x10000;
      out += String.fromCharCode(0xd800 + (rest >> 10), 0xdc00 + (rest & 1023));
      i += 3;
    }
  }
  return out;
}

// Load this device's key pair, or make a new one on first use.
export async function ensureChatDevice() {
  const saved = await loadChatDevice();
  if (saved && saved.deviceId && saved.public && saved.secret) return saved;
  const pair = nacl.box.keyPair();
  const device = {
    deviceId: Array.from(getRandomBytes(8), (b) => b.toString(16).padStart(2, '0')).join(''),
    public: toBase64(pair.publicKey),
    secret: toBase64(pair.secretKey),
  };
  await saveChatDevice(device);
  return device;
}

// Seal a small key for one device. The device private key opens it.
// Layout: ephemeral public key (32) + nonce (24) + box.
function sealForDevice(contentKey, publicKey) {
  const eph = nacl.box.keyPair();
  const nonce = getRandomBytes(nacl.box.nonceLength);
  const box = nacl.box(contentKey, nonce, publicKey, eph.secretKey);
  const out = new Uint8Array(nacl.box.publicKeyLength + nacl.box.nonceLength + box.length);
  out.set(eph.publicKey, 0);
  out.set(nonce, nacl.box.publicKeyLength);
  out.set(box, nacl.box.publicKeyLength + nacl.box.nonceLength);
  return out;
}

function openFromDevice(sealed, secretKey) {
  const pubLen = nacl.box.publicKeyLength;
  const nonceLen = nacl.box.nonceLength;
  if (sealed.length < pubLen + nonceLen + 16) return null;
  const ephPublic = sealed.slice(0, pubLen);
  const nonce = sealed.slice(pubLen, pubLen + nonceLen);
  const box = sealed.slice(pubLen + nonceLen);
  return nacl.box.open(box, nonce, ephPublic, secretKey);
}

// Lock the text for a list of device public keys: [[deviceId, base64Key], ...].
// Returns the envelope saved in Firestore. It holds no readable text.
export async function encryptForDevices(text, deviceKeys) {
  const plain = utf8ToBytes(text);
  const nonce = getRandomBytes(24);
  const contentKey = getRandomBytes(32);
  const locked = nacl.secretbox(plain, nonce, contentKey);
  const keys = {};
  deviceKeys.forEach(([deviceId, publicKey]) => {
    try {
      const pub = fromBase64(publicKey);
      if (pub.length !== nacl.box.publicKeyLength) return;
      keys[deviceId] = toBase64(sealForDevice(contentKey, pub));
    } catch {
      // A bad key for one device does not stop the other devices.
    }
  });
  return {
    v: 1,
    alg: ENCRYPTION_ALG,
    n: toBase64(nonce),
    c: toBase64(locked),
    k: keys,
  };
}

// Open an envelope on this device. Returns null when this device cannot read it.
export async function decryptEnvelope(enc) {
  try {
    if (!enc || typeof enc !== 'object' || !enc.c || !enc.n || !enc.k) return null;
    const device = await loadChatDevice();
    if (!device) return null;
    const sealed = enc.k[device.deviceId];
    if (!sealed) return null;
    const secret = fromBase64(device.secret);
    const contentKey = openFromDevice(fromBase64(sealed), secret);
    if (!contentKey) return null;
    const plain = nacl.secretbox.open(fromBase64(enc.c), fromBase64(enc.n), contentKey);
    if (!plain) return null;
    return utf8FromBytes(plain);
  } catch {
    return null;
  }
}

// Public keys of every device in a user profile's chatKeys map.
export function deviceKeysFromMap(chatKeys) {
  if (!chatKeys || typeof chatKeys !== 'object') return [];
  return Object.entries(chatKeys).filter(
    ([id, key]) => typeof id === 'string' && id.length > 0 && typeof key === 'string' && key.length > 0
  );
}
