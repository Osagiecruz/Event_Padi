import crypto from 'node:crypto';
import { v2 as cloudinary } from 'cloudinary';

export const PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'event-padi-6171c';
export const CLOUD_NAME = process.env.CLOUDINARY_CLOUD_NAME || 'hbsafm3p';

const CERT_URL = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
let certCache = { at: 0, certs: {} };

export function cors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
}

export function hasCloudKeys() {
  return Boolean(process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET);
}

export function getCloudinary() {
  cloudinary.config({
    cloud_name: CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
  });
  return cloudinary;
}

async function getCert(kid) {
  const fresh = Date.now() - certCache.at < 60 * 60 * 1000;
  if (fresh && certCache.certs[kid]) return certCache.certs[kid];
  const response = await fetch(CERT_URL);
  if (!response.ok) return null;
  certCache = { at: Date.now(), certs: await response.json() };
  return certCache.certs[kid] || null;
}

// Check the Firebase ID token sent as "Authorization: Bearer <token>".
// Returns { uid, token } or null when the token is missing or not valid.
export async function verifyRequest(req) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) return null;

  const parts = token.split('.');
  if (parts.length !== 3) return null;

  let head;
  let payload;
  try {
    head = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  } catch {
    return null;
  }

  const cert = await getCert(head.kid);
  if (!cert) return null;

  try {
    const key = new crypto.X509Certificate(cert).publicKey;
    const ok = crypto.verify('RSA-SHA256', Buffer.from(`${parts[0]}.${parts[1]}`), key, Buffer.from(parts[2], 'base64url'));
    if (!ok) return null;
  } catch {
    return null;
  }

  const now = Math.floor(Date.now() / 1000);
  if (payload.aud !== PROJECT_ID) return null;
  if (payload.iss !== `https://securetoken.google.com/${PROJECT_ID}`) return null;
  if (!payload.sub || payload.exp <= now || payload.iat > now + 60) return null;

  return { uid: payload.sub, token };
}

// Read the user's role from Firestore, using the user's own token and rules.
export async function getRole(uid, token) {
  const url = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/users/${encodeURIComponent(uid)}`;
  const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) return null;
  const data = await response.json().catch(() => ({}));
  return data?.fields?.role?.stringValue || null;
}
