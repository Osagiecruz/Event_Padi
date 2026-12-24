import { cors, verifyRequest } from '../server/cloud.js';
import {
  serviceAccount,
  hasServiceAccount,
  getDocument,
  messagingToken,
} from '../server/firebaseAdmin.js';

// Sends a phone push to the other person in a chat when a message is sent.
// The message text is encrypted, so the push only says who sent it.
// Uses FIREBASE_SERVICE_ACCOUNT (already used for paid tickets).

function str(field) {
  return field?.stringValue || '';
}

function clean(value) {
  return String(value || '').trim();
}

async function sendOne(account, accessToken, message) {
  const project = clean(account.project_id) || 'event-padi-6171c';
  const response = await fetch(`https://fcm.googleapis.com/v1/projects/${project}/messages:send`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ message }),
  });
  return response.ok;
}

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

  const cid = String(body.conversationId || '').trim();
  if (!cid || cid.length > 220 || !/^[A-Za-z0-9._-]+$/.test(cid)) {
    return res.status(400).json({ error: 'Unknown chat.' });
  }

  if (!hasServiceAccount()) {
    return res.status(503).json({ ok: false, error: 'Push notifications are not set up yet.' });
  }

  try {
    const account = serviceAccount();
    const convo = await getDocument(account, `conversations/${encodeURIComponent(cid)}`);
    if (!convo) return res.status(404).json({ ok: false, error: 'Chat not found.' });

    const participants = (convo.participants?.arrayValue?.values || [])
      .map((v) => v.stringValue)
      .filter(Boolean);
    if (!participants.includes(auth.uid)) {
      return res.status(403).json({ ok: false, error: 'Not your chat.' });
    }
    const otherUid = participants.find((p) => p !== auth.uid);
    if (!otherUid) return res.status(404).json({ ok: false, error: 'Chat not found.' });

    const status = str(convo.status);
    const requestedBy = str(convo.requestedBy);
    const canSend = status === 'accepted' || (status === 'pending' && requestedBy === auth.uid);
    if (!canSend) return res.status(200).json({ ok: true, sent: 0 });

    const [sender, recipient] = await Promise.all([
      getDocument(account, `users/${encodeURIComponent(auth.uid)}`),
      getDocument(account, `users/${encodeURIComponent(otherUid)}`),
    ]);

    const senderName =
      str(sender?.displayName) ||
      str(sender?.email).split('@')[0] ||
      'EventPadi user';
    const eventTitle = str(convo.eventTitle);

    const tokenFields = recipient?.pushTokens?.mapValue?.fields || {};
    const tokens = Array.from(
      new Set(
        Object.values(tokenFields)
          .map((entry) => str(entry?.mapValue?.fields?.token))
          .filter(Boolean)
      )
    );
    if (tokens.length === 0) return res.status(200).json({ ok: true, sent: 0 });

    const accessToken = await messagingToken(account);
    const notificationBody = eventTitle
      ? `New message about ${eventTitle}`
      : 'You have a new message';

    let sent = 0;
    for (const token of tokens) {
      try {
        const ok = await sendOne(account, accessToken, {
          token,
          notification: { title: senderName, body: notificationBody },
          data: {
            type: 'chat_message',
            conversationId: cid,
            eventId: str(convo.eventId),
          },
          android: {
            priority: 'high',
            notification: {
              channel_id: 'chat-messages',
              sound: 'default',
            },
          },
        });
        if (ok) sent += 1;
      } catch {
        // Try the next device.
      }
    }
    return res.status(200).json({ ok: true, sent });
  } catch {
    return res.status(500).json({ ok: false, error: 'Could not send the push.' });
  }
}
