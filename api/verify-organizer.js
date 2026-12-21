import { cors, hasCloudKeys, verifyRequest } from '../server/cloud.js';
import { checkIdFormat, numberOnDocument, nameOnDocument, documentTypeMatches } from '../server/idRules.js';
import {
  downloadPrivateImage,
  readDocumentText,
  faceFromId,
  faceFromSelfie,
  yawValue,
  faceDistance,
  parsePrivateRef,
} from '../server/biometrics.js';

export const config = {
  maxDuration: 60,
  includeFiles: [
    'node_modules/@tensorflow/tfjs-backend-wasm/dist/*.wasm',
    'node_modules/tesseract.js-core/*',
    'node_modules/tesseract.js/src/worker-script/node/*',
  ],
};

const MAX_MATCH_DISTANCE = 0.5;
const MAX_SELFIE_DISTANCE = 0.5;

// Checks the ID number, the ID document, the liveness photos and the face
// match before an organizer can send their account for review.
export default async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed.' });

  const auth = await verifyRequest(req).catch(() => null);
  if (!auth) return res.status(401).json({ error: 'Please sign in again.' });
  if (!hasCloudKeys()) {
    return res.status(503).json({ error: 'Identity checks are not set up yet. Try again later.' });
  }

  let body = req.body;
  try {
    body = typeof body === 'string' ? JSON.parse(body || '{}') : (body || {});
  } catch {
    return res.status(400).json({ error: 'Bad request.' });
  }

  const legalName = String(body.legalName || '').trim();
  const idType = String(body.idType || '').trim();
  const rawIdNumber = String(body.idNumber || '').trim();
  const idDocumentUrl = String(body.idDocumentUrl || '').trim();
  const livenessUrls = Array.isArray(body.livenessUrls) ? body.livenessUrls.map((u) => String(u || '').trim()) : [];

  const errors = [];
  if (legalName.split(/\s+/).filter(Boolean).length < 2) {
    errors.push('Enter your full legal name as it appears on your ID.');
  }
  if (!idType) errors.push('Choose your ID type.');
  const format = checkIdFormat(idType, rawIdNumber);
  if (!format.ok) errors.push(format.message);
  if (!parsePrivateRef(idDocumentUrl, auth.uid)) {
    errors.push('Upload a clear JPG or PNG photo of the front of your ID.');
  }
  if (livenessUrls.length !== 3 || livenessUrls.some((u) => !parsePrivateRef(u, auth.uid))) {
    errors.push('Complete all 3 liveness photos with your front camera.');
  }
  if (new Set([idDocumentUrl, ...livenessUrls]).size !== livenessUrls.length + 1) {
    errors.push('Use different photos for your ID and your liveness check.');
  }
  if (errors.length) return res.status(400).json({ ok: false, error: errors[0], errors });

  try {
    const [docBuffer, ...selfieBuffers] = await Promise.all([
      downloadPrivateImage(idDocumentUrl, auth.uid),
      ...livenessUrls.map((u) => downloadPrivateImage(u, auth.uid)),
    ]);

    // 1. Read the document text and match the name, number and ID type.
    const text = await readDocumentText(docBuffer);
    if (text.replace(/\s/g, '').length < 12) {
      errors.push('We could not read your ID document. Upload a clear photo of the front.');
    } else {
      if (!numberOnDocument(format.number, text)) {
        errors.push(`The ID number does not match the number on your ${idType}. Check it and try again.`);
      }
      if (!nameOnDocument(legalName, text).ok) {
        errors.push(`Your legal name does not match the name on your ${idType}. Use the full name printed on it.`);
      }
      if (!documentTypeMatches(idType, text)) {
        errors.push(`The document does not look like a ${idType}. Pick the correct ID type or upload that ID.`);
      }
    }

    // 2. Liveness: three live frames, one front and two turns of the head.
    const idFace = await faceFromId(docBuffer);
    if (!idFace) {
      errors.push('We could not find a face on your ID document. Upload a clear photo of the front.');
    }

    const selfieFaces = [];
    for (const buffer of selfieBuffers) {
      const found = await faceFromSelfie(buffer);
      if (found.error) errors.push(found.error);
      else selfieFaces.push(found.face);
    }

    if (selfieFaces.length !== 3) {
      // One clear error is enough here.
      const faceError = errors.find((e) => /liveness photo/i.test(e) || /one person/i.test(e));
      return res.status(200).json({
        ok: false,
        error: faceError || 'The liveness photos could not be checked. Retake them.',
        errors: [faceError || 'The liveness photos could not be checked. Retake them.'],
        checks: { idNumber: format.number, documentText: false },
      });
    }

    // The same person in all three frames.
    for (let i = 1; i < 3; i += 1) {
      if (faceDistance(selfieFaces[0], selfieFaces[i]) > MAX_SELFIE_DISTANCE) {
        errors.push('The liveness photos do not look like the same person. Start the liveness check again.');
        break;
      }
    }

    // The head must move between the front, left and right frames.
    const yaws = selfieFaces.map(yawValue);
    const move1 = yaws[1] - yaws[0];
    const move2 = yaws[2] - yaws[0];
    const spread = Math.max(...yaws) - Math.min(...yaws);
    // One photo must turn each way from the front photo.
    const turned = Math.abs(move1) >= 0.025
      && Math.abs(move2) >= 0.025
      && Math.sign(move1) !== Math.sign(move2)
      && spread >= 0.05;
    if (!turned) {
      errors.push('We could not see your head turn. Start the liveness check again and follow each step.');
    }

    // 3. Compare the front liveness photo with the photo on the ID.
    let distance = null;
    if (idFace) {
      distance = faceDistance(idFace, selfieFaces[0]);
      if (distance > MAX_MATCH_DISTANCE) {
        errors.push('Your live photo does not match the photo on your ID. Use your own ID and try again.');
      }
    }

    const checks = {
      idNumber: format.number,
      idType,
      documentText: !errors.some((e) => /ID document|ID number|legal name|does not look like/i.test(e)),
      liveness: selfieFaces.length === 3 && turned,
      faceMatch: distance !== null && distance <= MAX_MATCH_DISTANCE,
      faceDistance: distance === null ? null : Number(distance.toFixed(3)),
      checkedAt: new Date().toISOString(),
    };

    if (errors.length) {
      return res.status(200).json({ ok: false, error: errors[0], errors, checks });
    }
    return res.status(200).json({ ok: true, checks: { ...checks, passed: true }, message: 'ID and liveness checks passed.' });
  } catch (err) {
    console.error('Organizer identity check failed:', err?.message || err);
    const message = err?.message && /photo|image|upload|JPG|PNG/i.test(err.message)
      ? err.message
      : 'Could not check your ID right now. Try again in a moment.';
    return res.status(200).json({ ok: false, error: message, errors: [message] });
  }
}
