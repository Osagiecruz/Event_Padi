import { cors, hasCloudKeys, checkCloudKeys, getCloudinary, verifyRequest, CLOUD_NAME, cloudKey, cloudSecret } from '../server/cloud.js';

// Returns a short-lived signed request so the app can upload one private
// verification document to Cloudinary as an "authenticated" asset.
export default async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed.' });

  const auth = await verifyRequest(req).catch(() => null);
  if (!auth) return res.status(401).json({ error: 'Please sign in again.' });

  if (!hasCloudKeys()) {
    return res.status(503).json({ error: 'Private document upload is not set up yet.' });
  }

  const keysOk = await checkCloudKeys();
  if (keysOk === false) {
    console.error('Cloudinary rejected CLOUDINARY_API_KEY / CLOUDINARY_API_SECRET.');
    return res.status(503).json({
      error: 'Private document upload is not set up correctly. Paste a link to your document instead.',
    });
  }

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const fileName = String(body.fileName || 'file.jpg');
  const contentType = String(body.contentType || '').toLowerCase();

  const isImage = contentType.startsWith('image/');
  const isPdf = contentType === 'application/pdf';
  if (!isImage && !isPdf) {
    return res.status(400).json({ error: 'Only photos and PDF files are allowed.' });
  }

  const safe = fileName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-60) || (isPdf ? 'file.pdf' : 'file.jpg');
  const dot = safe.lastIndexOf('.');
  const ext = (dot > 0 ? safe.slice(dot + 1) : isPdf ? 'pdf' : 'jpg').toLowerCase();
  const base = dot > 0 ? safe.slice(0, dot) : safe;

  const resourceType = isPdf ? 'raw' : 'image';
  const stamp = `${Date.now()}-${base}`;
  // Image and video IDs leave out the extension. Raw files (PDF) keep it.
  const publicId = isPdf
    ? `verification/${auth.uid}/${stamp}.${ext}`
    : `verification/${auth.uid}/${stamp}`;

  const timestamp = Math.floor(Date.now() / 1000);
  const cloudinary = getCloudinary();
  const signature = cloudinary.utils.api_sign_request(
    { public_id: publicId, timestamp, type: 'authenticated' },
    cloudSecret(),
  );

  return res.status(200).json({
    cloudName: CLOUD_NAME,
    apiKey: cloudKey(),
    timestamp,
    signature,
    publicId,
    resourceType,
    format: isPdf ? '' : ext,
    reference: `cld:authenticated:${resourceType}:${isPdf ? '' : ext}:${publicId}`,
  });
}
