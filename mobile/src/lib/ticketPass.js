// EventPadi ticket pass helpers shared by the web app and the mobile app.
// A ticket QR code holds one text line: ep1|eventId|uid|ticketCode
export const TICKET_PREFIX = 'ep1';
export const TICKET_CACHE_KEY = 'eventpadi_tickets_v1';
export const TICKET_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

// Random code for a free reservation. Paid ticket codes come from the server.
export function makeTicketCode(length = 12) {
  const alphabet = TICKET_CODE_ALPHABET;
  const out = [];
  const cryptoObj = typeof globalThis !== 'undefined' ? globalThis.crypto : null;
  if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
    const buf = new Uint8Array(length);
    cryptoObj.getRandomValues(buf);
    for (let i = 0; i < length; i += 1) out.push(alphabet[buf[i] % alphabet.length]);
  } else {
    for (let i = 0; i < length; i += 1) out.push(alphabet[Math.floor(Math.random() * alphabet.length)]);
  }
  return out.join('');
}

export function ticketPayload(eventId, uid, ticketCode = '') {
  return [TICKET_PREFIX, String(eventId || ''), String(uid || ''), String(ticketCode || '')].join('|');
}

// Reads the text from a scanned QR code. Returns null when it is not a ticket.
export function parseTicketPayload(raw) {
  const text = String(raw || '').trim();
  const parts = text.split('|');
  if (parts.length !== 4 || parts[0] !== TICKET_PREFIX) return null;
  const eventId = parts[1];
  const uid = parts[2];
  const ticketCode = parts[3];
  if (!eventId || !uid || eventId.length > 100 || uid.length > 100) return null;
  if (eventId.includes('/') || uid.includes('/')) return null;
  if (ticketCode && !/^[A-Z2-9]{6,24}$/.test(ticketCode)) return null;
  return { eventId, uid, ticketCode };
}
