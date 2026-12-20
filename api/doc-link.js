import { cors, hasCloudKeys, getCloudinary, verifyRequest, getRole } from '../server/cloud.js';

const LINK_SECONDS = 300;

// Gives a short-lived link to one private verification document.
// The owner of the document and admins can get a link. Other users cannot.
export default async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed.' });

  const auth = await verifyRequest(req).catch(() => null);
  if (!auth) return res.status(401).json({ error: 'Please sign in again.' });

  if (!hasCloudKeys()) {
    return res.status(503).json({ error: 'Private documents are not set up yet.' });
  }

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const reference = String(body.reference || '').trim();
  const parts = reference.split(':');
  if (parts[0] !== 'cld' || parts[1] !== 'authenticated' || parts.length < 5) {
    return res.status(400).json({ error: 'Unknown document.' });
  }

  const resourceType = parts[2];
  const format = parts[3];
  const publicId = parts.slice(4).join(':');

  if (!['image', 'video', 'raw'].includes(resourceType) || !publicId.startsWith('verification/')) {
    return res.status(400).json({ error: 'Unknown document.' });
  }

  const isOwner = publicId.startsWith(`verification/${auth.uid}/`);
  if (!isOwner) {
    const role = await getRole(auth.uid, auth.token).catch(() => null);
    if (role !== 'admin') {
      return res.status(403).json({ error: 'You cannot open this document.' });
    }
  }

  const expiresAt = Math.floor(Date.now() / 1000) + LINK_SECONDS;
  const cloudinary = getCloudinary();
  const url = cloudinary.utils.private_download_url(
    publicId,
    resourceType === 'raw' ? '' : format,
    { type: 'authenticated', resource_type: resourceType, expires_at: expiresAt },
  );

  return res.status(200).json({ url, expiresAt });
}
