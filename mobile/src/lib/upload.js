// Cloudinary is used for files instead of Firebase Storage.
// Event photos and videos go to a public folder. Verification documents are
// private: the API signs the upload, and only the owner or an admin can get a
// short-lived link to open them. See api/ and server/ for the server side.

const CLOUD_NAME = process.env.EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME || 'hbsafm3p';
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

async function postPublicUpload(file, preset) {
  const form = new FormData();
  form.append('file', filePart(file.uri, file.name, file.type));
  form.append('upload_preset', preset);
  const response = await fetch(`https://api.cloudinary.com/v1_1/${CLOUD_NAME}/auto/upload`, {
    method: 'POST',
    body: form,
  });
  const data = await response.json().catch(() => ({}));
  return { response, data };
}

// Upload a public event photo or video. Returns a normal HTTPS link.
// file is { uri, name, type } from the image picker.
export async function uploadEventMedia(file) {
  let { response, data } = await postPublicUpload(file, UPLOAD_PRESET);
  // If a custom preset is missing or signed, retry with the app's public preset.
  if ((!response.ok || !data.secure_url) && UPLOAD_PRESET !== DEFAULT_PRESET) {
    ({ response, data } = await postPublicUpload(file, DEFAULT_PRESET));
  }
  if (!response.ok || !data.secure_url) {
    throw new Error(data?.error?.message || `Upload failed (${response.status}). Try a smaller file.`);
  }
  return data.secure_url;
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

  const form = new FormData();
  form.append('file', filePart(file.uri, file.name, file.type));
  form.append('api_key', sign.apiKey);
  form.append('timestamp', String(sign.timestamp));
  form.append('signature', sign.signature);
  form.append('public_id', sign.publicId);
  form.append('type', 'authenticated');

  const uploadResponse = await fetch(
    `https://api.cloudinary.com/v1_1/${sign.cloudName}/${sign.resourceType}/upload`,
    { method: 'POST', body: form },
  );
  const uploaded = await uploadResponse.json().catch(() => ({}));
  if (!uploadResponse.ok) {
    throw new Error(uploaded?.error?.message || 'Upload failed.');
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
