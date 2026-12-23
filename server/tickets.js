import crypto from 'node:crypto';
import { PROJECT_ID } from './cloud.js';

// Paystack helpers for paid event tickets. The secret key stays on the server.
function cleanEnv(value) {
  return String(value || '').trim().replace(/^['"]|['"]$/g, '').trim();
}

const PAYSTACK_API = 'https://api.paystack.co';

export function paystackSecret() {
  return cleanEnv(process.env.PAYSTACK_SECRET_KEY);
}

export function hasPaystackKey() {
  return Boolean(paystackSecret());
}

export async function paystackFetch(path, options = {}) {
  const response = await fetch(`${PAYSTACK_API}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${paystackSecret()}`,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const data = await response.json().catch(() => ({}));
  return { ok: response.ok, status: response.status, data };
}

// Read one event with the public Firestore REST API. Events are readable by
// anyone, so no token is needed.
export async function getEvent(eventId) {
  const url = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/events/${encodeURIComponent(eventId)}`;
  const response = await fetch(url);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('Could not read the event.');
  const doc = await response.json();
  const f = doc.fields || {};
  return {
    id: eventId,
    title: f.title?.stringValue || 'EventPadi event',
    price: Number(f.price?.integerValue ?? f.price?.doubleValue ?? 0) || 0,
    status: f.status?.stringValue || 'published',
  };
}

// A new reference for one checkout attempt.
export function ticketReference() {
  return `ep-${Date.now().toString(36)}-${crypto.randomBytes(5).toString('hex')}`;
}

// Paystack metadata can come back as an object or as JSON text.
export function metadataOf(transaction) {
  let metadata = transaction?.metadata || {};
  if (typeof metadata === 'string') {
    try {
      metadata = JSON.parse(metadata);
    } catch {
      metadata = {};
    }
  }
  return metadata && typeof metadata === 'object' ? metadata : {};
}

// The payment record that is saved on the registration.
export function paymentFromTransaction(transaction, eventPrice) {
  return {
    provider: 'paystack',
    reference: String(transaction.reference || ''),
    amount: eventPrice,
    currency: 'NGN',
    status: 'paid',
    channel: String(transaction.channel || ''),
    paidAt: transaction.paid_at ? new Date(transaction.paid_at).toISOString() : new Date().toISOString(),
  };
}

// The public web address that Paystack sends the buyer back to.
export function callbackOrigin(req) {
  const origin = String(req.headers.origin || '').trim();
  if (/^https?:\/\/[a-z0-9.-]+(:\d+)?$/i.test(origin)) return origin.replace(/\/+$/, '');
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  if (/^[a-z0-9.-]+(:\d+)?$/i.test(host)) return `https://${host}`;
  return cleanEnv(process.env.APP_URL).replace(/\/+$/, '');
}
