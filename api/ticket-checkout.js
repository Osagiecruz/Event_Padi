import { cors, verifyRequest } from '../server/cloud.js';
import {
  hasPaystackKey,
  paystackFetch,
  getEvent,
  ticketReference,
  callbackOrigin,
} from '../server/tickets.js';

// Starts a Paystack checkout for one paid event. The price comes from the
// event document, never from the app. Returns the payment page link and the
// reference the app checks after the buyer comes back.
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

  const eventId = String(body.eventId || '').trim();
  if (!eventId || eventId.includes('/') || eventId.length > 100) {
    return res.status(400).json({ error: 'Choose an event first.' });
  }

  if (!hasPaystackKey()) {
    return res.status(503).json({ error: 'Ticket payments are not set up yet. Try again later.' });
  }

  const email = String(auth.email || '').trim();
  if (!email) {
    return res.status(400).json({ error: 'Your account needs an email address to buy a ticket.' });
  }

  try {
    const event = await getEvent(eventId);
    if (!event) return res.status(404).json({ error: 'Event not found.' });
    if (event.status !== 'published') {
      return res.status(400).json({ error: 'This event is not open for ticket sales.' });
    }
    if (!(event.price > 0)) {
      return res.status(400).json({ error: 'This event is free. Reserve your spot instead.' });
    }

    const reference = ticketReference();
    const origin = callbackOrigin(req);
    const init = await paystackFetch('/transaction/initialize', {
      method: 'POST',
      body: JSON.stringify({
        email,
        amount: Math.round(event.price * 100),
        currency: 'NGN',
        reference,
        callback_url: origin ? `${origin}/event-details/${encodeURIComponent(eventId)}` : undefined,
        metadata: { eventId, uid: auth.uid, eventTitle: event.title },
      }),
    });
    const data = init.data?.data;
    if (!init.ok || !init.data?.status || !data?.authorization_url) {
      console.error('Paystack initialize failed:', init.data?.message || init.status);
      return res.status(502).json({ error: 'Could not start checkout. Try again in a moment.' });
    }

    return res.status(200).json({
      ok: true,
      reference: data.reference || reference,
      authorizationUrl: data.authorization_url,
      amount: event.price,
    });
  } catch (err) {
    console.error('Ticket checkout failed:', err?.message || err);
    return res.status(502).json({ error: 'Could not start checkout. Check your connection and try again.' });
  }
}
