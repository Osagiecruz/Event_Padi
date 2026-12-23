import crypto from 'node:crypto';
import { PROJECT_ID } from './cloud.js';
import {
  serviceAccount,
  getDocument,
  createDocument,
  addDocument,
  textField,
  boolField,
  numberField,
  timestampField,
  mapField,
} from './firebaseAdmin.js';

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
    createdBy: f.createdBy?.stringValue || '',
  };
}

// A random code printed in the ticket QR code. The organizer scans it at the door.
function newTicketCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(12);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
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

// True when the server has a Firebase service account to save paid tickets.
export function hasTicketStore() {
  return Boolean(serviceAccount());
}

// Saves a paid ticket with the Firebase service account. Firestore rules block
// paid ticket writes from the app, so this is the only place they are saved.
// Calling it twice for the same buyer keeps the first ticket.
export async function savePaidTicket({ uid, email, event, payment }) {
  const account = serviceAccount();
  if (!account) throw new Error('Ticket saving is not set up.');

  const regId = `${event.id}__${uid}`;
  const path = `registrations/${encodeURIComponent(regId)}`;

  // The buyer profile gives the name and photo shown in the attendee list.
  const profile = (await getDocument(account, `users/${encodeURIComponent(uid)}`).catch(() => null)) || {};
  const userName = profile.displayName?.stringValue || (email ? email.split('@')[0] : 'EventPadi user');
  const userPhoto = profile.photoURL?.stringValue || '';

  const fields = {
    eventId: textField(event.id),
    eventTitle: textField(event.title || ''),
    uid: textField(uid),
    userName: textField(userName),
    userEmail: textField(email || ''),
    userPhoto: textField(userPhoto),
    status: textField('going'),
    ticketCode: textField(newTicketCode()),
    createdAt: timestampField(),
    payment: mapField({
      provider: textField(payment.provider),
      reference: textField(payment.reference),
      amount: numberField(payment.amount),
      currency: textField(payment.currency),
      status: textField('paid'),
      channel: textField(payment.channel),
      paidAt: textField(payment.paidAt),
    }),
  };

  const saved = await createDocument(account, path, fields, { mustNotExist: true });
  if (saved.ok && event.createdBy && event.createdBy !== uid) {
    try {
      await addDocument(account, 'notifications', {
        userId: textField(event.createdBy),
        actorId: textField(uid),
        actorName: textField(userName),
        actorPhoto: textField(userPhoto),
        type: textField('registration'),
        eventId: textField(event.id),
        eventTitle: textField(event.title || ''),
        message: textField(`${userName} bought a ticket for ${event.title}.`),
        read: boolField(false),
        createdAt: timestampField(),
      });
    } catch {
      // The ticket is saved. A missed notification is not fatal.
    }
  }
  return { alreadySaved: !saved.ok, userName, userPhoto };
}

// The public web address that Paystack sends the buyer back to.
export function callbackOrigin(req) {
  const origin = String(req.headers.origin || '').trim();
  if (/^https?:\/\/[a-z0-9.-]+(:\d+)?$/i.test(origin)) return origin.replace(/\/+$/, '');
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  if (/^[a-z0-9.-]+(:\d+)?$/i.test(host)) return `https://${host}`;
  return cleanEnv(process.env.APP_URL).replace(/\/+$/, '');
}
