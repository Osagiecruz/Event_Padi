// Cloudinary is used for files instead of Firebase Storage.
// Event photos and videos go to a public folder. Verification documents are
// private: the API signs the upload, and only the owner or an admin can get a
// short-lived link to open them. See api/ and server/ for the server side.

import { Platform } from 'react-native';

const DEFAULT_CLOUD = 'hbsafm3p';
const CLOUD_NAME = process.env.EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME || DEFAULT_CLOUD;
const DEFAULT_PRESET = 'eventpadi_media';
const UPLOAD_PRESET = process.env.EXPO_PUBLIC_CLOUDINARY_UPLOAD_PRESET || DEFAULT_PRESET;
const API_BASE = (process.env.EXPO_PUBLIC_API_BASE_URL || '').replace(/\/+$/, '');

export function safeName(name) {
  return String(name || 'file').replace(/[^a-zA-Z0-9._-]/g, '_').slice(-60);
}

export function isPrivateDoc(value) {
  return typeof value === 'string' && value.startsWith('cld:authenticated:');
}

function filePart(uri, name, type) {
  return { uri, name: safeName(name), type: type || 'application/octet-stream' };
}

// Expo's global fetch cannot send a phone photo as a form part. It throws
// "Unsupported FormDataPart implementation". XMLHttpRequest can send it.
function postNative(url, parts) {
  return new Promise((resolve, reject) => {
    const form = new FormData();
    for (const [key, value] of parts) form.append(key, value);
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    xhr.timeout = 120000;
    xhr.onload = () => {
      let data = {};
      try {
        data = JSON.parse(xhr.responseText || '{}');
      } catch {
        data = {};
      }
      resolve({ ok: xhr.status >= 200 && xhr.status < 300, status: xhr.status, data });
    };
    xhr.onerror = () => reject(new Error('No connection. Check your network and try again.'));
    xhr.ontimeout = () => reject(new Error('Upload timed out. Check your connection and try again.'));
    xhr.send(form);
  });
}

// On the web version of the app the browser needs a real file (Blob).
async function postWeb(url, parts) {
  const form = new FormData();
  for (const [key, value] of parts) {
    if (key === 'file') {
      const blob = await (await fetch(value.uri)).blob();
      form.append('file', blob, value.name);
    } else {
      form.append(key, String(value));
    }
  }
  const response = await fetch(url, { method: 'POST', body: form });
  const data = await response.json().catch(() => ({}));
  return { ok: response.ok, status: response.status, data };
}

async function postUpload(url, parts) {
  try {
    if (Platform.OS === 'web') return await postWeb(url, parts);
    return await postNative(url, parts);
  } catch (e) {
    return { ok: false, status: 0, data: { error: { message: e?.message || 'Check your connection and try again.' } } };
  }
}

async function postPublicUpload(file, cloud, preset) {
  return postUpload(`https://api.cloudinary.com/v1_1/${cloud}/auto/upload`, [
    ['file', filePart(file.uri, file.name, file.type)],
    ['upload_preset', preset],
  ]);
}

// Upload a public event photo or video. Returns a normal HTTPS link.
// file is { uri, name, type } from the image picker.
export async function uploadEventMedia(file) {
  const attempts = [[CLOUD_NAME, UPLOAD_PRESET]];
  if (UPLOAD_PRESET !== DEFAULT_PRESET) attempts.push([CLOUD_NAME, DEFAULT_PRESET]);
  if (CLOUD_NAME !== DEFAULT_CLOUD) attempts.push([DEFAULT_CLOUD, DEFAULT_PRESET]);

  let last = { ok: false, status: 0, data: {} };
  for (const [cloud, preset] of attempts) {
    last = await postPublicUpload(file, cloud, preset);
    if (last.ok && last.data?.secure_url) return last.data.secure_url;
  }
  throw new Error(last.data?.error?.message || `Upload failed (${last.status}). Try a smaller file.`);
}

// Upload a private verification document (photo or PDF).
// Returns a private reference string to save on the user's profile.
export async function uploadPrivateDoc(token, file) {
  const signResponse = await fetch(`${API_BASE}/api/doc-upload-sign`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ fileName: file.name, contentType: file.type }),
  });
  const sign = await signResponse.json().catch(() => ({}));
  if (!signResponse.ok) {
    throw new Error(sign?.error || 'Could not prepare the upload.');
  }

  const result = await postUpload(
    `https://api.cloudinary.com/v1_1/${sign.cloudName}/${sign.resourceType}/upload`,
    [
      ['file', filePart(file.uri, file.name, file.type)],
      ['api_key', sign.apiKey],
      ['timestamp', String(sign.timestamp)],
      ['signature', sign.signature],
      ['public_id', sign.publicId],
      ['type', 'authenticated'],
    ]
  );
  if (!result.ok || !result.data?.public_id) {
    const message = result.data?.error?.message || 'Upload failed.';
    if (result.status === 401 || /signature/i.test(message)) {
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
