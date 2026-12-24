import crypto from 'node:crypto';
import { PROJECT_ID } from './cloud.js';

// Small Firestore client for the server. It signs in with a Firebase service
// account (FIREBASE_SERVICE_ACCOUNT) and writes with the Admin access level,
// so Firestore rules do not block it. No extra package is needed.

function cleanEnv(value) {
  return String(value || '').trim().replace(/^['"]|['"]$/g, '').trim();
}

// Reads the service account JSON from FIREBASE_SERVICE_ACCOUNT. The value may
// be the JSON text or the same JSON saved as base64 text.
export function serviceAccount() {
  const raw = cleanEnv(process.env.FIREBASE_SERVICE_ACCOUNT);
  if (!raw) return null;
  const parse = (text) => {
    try {
      const data = JSON.parse(text);
      return data && data.client_email && data.private_key ? data : null;
    } catch {
      return null;
    }
  };
  const direct = parse(raw);
  if (direct) return direct;
  try {
    return parse(Buffer.from(raw, 'base64').toString('utf8'));
  } catch {
    return null;
  }
}

export function hasServiceAccount() {
  return Boolean(serviceAccount());
}

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
let tokenCache = { email: '', scope: '', expiresAt: 0, token: '' };

function base64url(value) {
  return Buffer.from(value).toString('base64url');
}

// Gets a short-lived Google access token for the given scope.
async function accessToken(account, scope = 'https://www.googleapis.com/auth/datastore') {
  if (
    tokenCache.token
    && tokenCache.email === account.client_email
    && tokenCache.scope === scope
    && Date.now() < tokenCache.expiresAt - 60_000
  ) {
    return tokenCache.token;
  }
  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = base64url(JSON.stringify({
    iss: account.client_email,
    scope,
    aud: TOKEN_URL,
    iat: now,
    exp: now + 3600,
  }));
  const unsigned = `${header}.${claims}`;
  const signature = crypto.createSign('RSA-SHA256').update(unsigned).sign(account.private_key, 'base64url');
  const assertion = `${unsigned}.${signature}`;

  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=${encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer')}&assertion=${encodeURIComponent(assertion)}`,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.access_token) {
    throw new Error(`Firestore sign-in failed: ${data.error || response.status}`);
  }
  tokenCache = {
    email: account.client_email,
    scope,
    expiresAt: Date.now() + Number(data.expires_in || 3600) * 1000,
    token: data.access_token,
  };
  return data.access_token;
}

// Short-lived token for sending Firebase Cloud Messaging pushes.
export async function messagingToken(account) {
  return accessToken(account, 'https://www.googleapis.com/auth/firebase.messaging');
}

function docUrl(account, path) {
  const project = cleanEnv(account.project_id) || PROJECT_ID;
  return `https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents/${path}`;
}

// Reads one document. Returns its fields, or null when it does not exist.
export async function getDocument(account, path) {
  const token = await accessToken(account);
  const response = await fetch(docUrl(account, path), { headers: { Authorization: `Bearer ${token}` } });
  if (response.status === 404) return null;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`Firestore read failed: ${response.status}`);
  return data.fields || {};
}

// Writes one document by id. With mustNotExist, an existing document is not
// changed and { ok: false, exists: true } is returned.
export async function createDocument(account, path, fields, { mustNotExist = false } = {}) {
  const token = await accessToken(account);
  const query = mustNotExist ? '?currentDocument.exists=false' : '';
  const response = await fetch(`${docUrl(account, path)}${query}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields }),
  });
  const data = await response.json().catch(() => ({}));
  if (response.ok) return { ok: true };
  const exists = response.status === 409 || data?.error?.status === 'ALREADY_EXISTS'
    || /already exists/i.test(data?.error?.message || '');
  if (mustNotExist && exists) return { ok: false, exists: true };
  throw new Error(`Firestore write failed: ${data?.error?.message || response.status}`);
}

// Adds a document to a collection with an automatic id.
export async function addDocument(account, collectionPath, fields) {
  const token = await accessToken(account);
  const response = await fetch(docUrl(account, collectionPath), {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`Firestore write failed: ${data?.error?.message || response.status}`);
  return { ok: true, name: data.name || '' };
}

export function textField(value) {
  return { stringValue: String(value ?? '') };
}

export function boolField(value) {
  return { booleanValue: Boolean(value) };
}

export function numberField(value) {
  const n = Number(value) || 0;
  return Number.isInteger(n) ? { integerValue: String(n) } : { doubleValue: n };
}

export function timestampField(date = new Date()) {
  return { timestampValue: date.toISOString() };
}

export function mapField(fields) {
  return { mapValue: { fields } };
}
