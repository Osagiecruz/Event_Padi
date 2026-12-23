// Paid ticket checkout. The server talks to Paystack and checks each payment.
// The secret key stays on the server. See api/ticket-checkout.js and
// api/ticket-verify.js.

const API_BASE = (process.env.EXPO_PUBLIC_API_BASE_URL || '').replace(/\/+$/, '');

async function postTicketApi(path, token, body) {
  let response;
  let result = {};
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
    result = await response.json().catch(() => ({}));
  } catch {
    throw new Error('No connection. Check your network and try again.');
  }
  if (!response.ok) {
    throw new Error(result.error || 'Something went wrong. Please try again.');
  }
  return result;
}

// Start a Paystack checkout for a paid event. Returns the payment page link
// and the reference to check after the buyer returns.
export async function startTicketCheckout(token, eventId) {
  const result = await postTicketApi('/api/ticket-checkout', token, { eventId });
  if (!result.ok || !result.authorizationUrl) {
    throw new Error(result.error || 'Could not start checkout.');
  }
  return {
    authorizationUrl: result.authorizationUrl,
    reference: result.reference || '',
    amount: result.amount || 0,
  };
}

// Check one payment with the server. ok is true only when Paystack confirmed it.
export async function verifyTicketPayment(token, reference) {
  return postTicketApi('/api/ticket-verify', token, { reference });
}
