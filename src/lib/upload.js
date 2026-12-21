// Cloudinary is used for files instead of Firebase Storage.
// Event photos and videos go to a public folder. Verification documents are
// private: the API signs the upload, and only the owner or an admin can get a
// short-lived link to open them. See api/ and server/ for the server side.

const DEFAULT_CLOUD = 'hbsafm3p';
const CLOUD_NAME = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME || DEFAULT_CLOUD;
const DEFAULT_PRESET = 'eventpadi_media';
const UPLOAD_PRESET = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET || DEFAULT_PRESET;
const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

export function safeName(name) {
  return String(name || 'file').replace(/[^a-zA-Z0-9._-]/g, '_').slice(-60);
}

export function isPrivateDoc(value) {
  return typeof value === 'string' && value.startsWith('cld:authenticated:');
}

async function postPublicUpload(file, cloud, preset) {
  try {
    const form = new FormData();
    form.append('file', file);
    form.append('upload_preset', preset);
    const response = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/auto/upload`, {
      method: 'POST',
      body: form,
    });
    const data = await response.json().catch(() => ({}));
    return { response, data };
  } catch {
    return { response: { ok: false, status: 0 }, data: { error: { message: 'No connection. Check your network and try again.' } } };
  }
}

// Upload a public event photo or video. Returns a normal HTTPS link.
// If a custom cloud or preset is missing or signed, retry with the app's own.
export async function uploadEventMedia(file) {
  const attempts = [[CLOUD_NAME, UPLOAD_PRESET]];
  if (UPLOAD_PRESET !== DEFAULT_PRESET) attempts.push([CLOUD_NAME, DEFAULT_PRESET]);
  if (CLOUD_NAME !== DEFAULT_CLOUD) attempts.push([DEFAULT_CLOUD, DEFAULT_PRESET]);

  let last = { response: { ok: false, status: 0 }, data: {} };
  for (const [cloud, preset] of attempts) {
    last = await postPublicUpload(file, cloud, preset);
    if (last.response.ok && last.data?.secure_url) return last.data.secure_url;
  }
  const { response, data } = last;
  throw new Error(data?.error?.message || `Upload failed (${response.status}). Try a smaller file.`);
}

// Upload a private verification document (photo or PDF).
// Returns a private reference string to save on the user's profile.
export async function uploadPrivateDoc(token, file) {
  let signResponse;
  let sign = {};
  try {
    signResponse = await fetch(`${API_BASE}/api/doc-upload-sign`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ fileName: file.name, contentType: file.type }),
    });
    sign = await signResponse.json().catch(() => ({}));
  } catch {
    throw new Error('No connection. Check your network and try again.');
  }
  if (!signResponse.ok) {
    throw new Error(sign?.error || 'Could not prepare the upload.');
  }

  const form = new FormData();
  form.append('file', file);
  form.append('api_key', sign.apiKey);
  form.append('timestamp', String(sign.timestamp));
  form.append('signature', sign.signature);
  form.append('public_id', sign.publicId);
  form.append('type', 'authenticated');

  let uploadResponse;
  let uploaded = {};
  try {
    uploadResponse = await fetch(
      `https://api.cloudinary.com/v1_1/${sign.cloudName}/${sign.resourceType}/upload`,
      { method: 'POST', body: form },
    );
    uploaded = await uploadResponse.json().catch(() => ({}));
  } catch {
    throw new Error('No connection. Check your network and try again.');
  }
  if (!uploadResponse.ok || !uploaded?.public_id) {
    const message = uploaded?.error?.message || 'Upload failed.';
    if (uploadResponse.status === 401 || /signature/i.test(message)) {
      throw new Error('Private document upload is not set up correctly. Paste a link to your document instead, or try again later.');
    }
    throw new Error(message);
  }
  return sign.reference;
}

// Ask the server for a short-lived link to a private document.
export async function openPrivateDoc(token, reference) {
  const response = await fetch(`${API_BASE}/api/doc-link`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ reference }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.url) {
    throw new Error(data?.error || 'Could not open the document.');
  }
  return data.url;
}

// Check the ID number, document, liveness photos and face match on the server.
export async function verifyOrganizerIdentity(token, details) {
  let response;
  let result = {};
  try {
    response = await fetch(`${API_BASE}/api/verify-organizer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(details),
    });
    result = await response.json().catch(() => ({}));
  } catch {
    throw new Error('No connection. Check your network and try again.');
  }
  if (!response.ok || !result.ok) {
    const message = result.error || 'Could not check your details. Try again.';
    const error = new Error(message);
    error.reasons = Array.isArray(result.errors) ? result.errors : [message];
    throw error;
  }
  return result.checks || {};
}
