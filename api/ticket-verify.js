import { cors, verifyRequest } from '../server/cloud.js';
import {
  hasPaystackKey,
  hasTicketStore,
  paystackFetch,
  getEvent,
  metadataOf,
  paymentFromTransaction,
  savePaidTicket,
} from '../server/tickets.js';

const PENDING_STATES = ['ongoing', 'pending', 'queued', 'processing'];

// Checks one payment with Paystack, then saves the paid ticket on the server
// with a Firebase service account. The app cannot write paid tickets itself.
export default async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed.' });

  const auth = await verifyRequest(req).catch(() => null);
  if (!auth) return res.status(401).json({ error: 'Please sign in again.' });

  let body = req.body;
  try {
    body = typeof body === 'string' ? JSON.parse(body || '{}') : (body || {});
  } catch {
    return res.status(400).json({ error: 'Bad request.' });
  }

  const reference = String(body.reference || '').trim();
  if (!reference || reference.length > 120 || !/^[a-zA-Z0-9._=-]+$/.test(reference)) {
    return res.status(400).json({ error: 'Unknown payment.' });
  }

  if (!hasPaystackKey() || !hasTicketStore()) {
    return res.status(503).json({ error: 'Ticket payments are not set up yet. Try again later.' });
  }

  try {
    const result = await paystackFetch(`/transaction/verify/${encodeURIComponent(reference)}`, { method: 'GET' });
    const tx = result.data?.data;
    if (!result.ok || !result.data?.status || !tx) {
      return res.status(200).json({ ok: false, error: 'We could not find this payment. Try again in a moment.' });
    }

    if (tx.status !== 'success') {
      if (PENDING_STATES.includes(tx.status)) {
        return res.status(200).json({
          ok: false,
          pending: true,
          error: 'We have not seen your payment yet. Finish the payment, then check again.',
        });
      }
      return res.status(200).json({ ok: false, error: 'This payment was not completed. You can try again.' });
    }

    const metadata = metadataOf(tx);
    if (String(metadata.uid || '') !== auth.uid) {
      return res.status(403).json({ error: 'This payment belongs to a different account.' });
    }

    const eventId = String(metadata.eventId || '');
    const event = eventId ? await getEvent(eventId) : null;
    if (!event || event.status !== 'published' || !(event.price > 0)) {
      return res.status(400).json({ error: 'This ticket is no longer on sale. Contact the organizer.' });
    }

    if (tx.currency !== 'NGN' || Number(tx.amount) !== Math.round(event.price * 100)) {
      return res.status(400).json({ error: 'The payment amount does not match the ticket price.' });
    }

    const payment = paymentFromTransaction(tx, event.price);
    try {
      await savePaidTicket({
        uid: auth.uid,
        email: auth.email || tx.customer?.email || '',
        event,
        payment,
      });
    } catch (saveError) {
      console.error('Ticket save failed:', saveError?.message || saveError);
      return res.status(502).json({
        error: 'Your payment is confirmed, but your ticket was not saved yet. Check the payment again in a moment.',
      });
    }

    return res.status(200).json({ ok: true, eventId, payment, saved: true });
  } catch (err) {
    console.error('Ticket verify failed:', err?.message || err);
    return res.status(502).json({ error: 'Could not check the payment right now. Try again in a moment.' });
  }
}
