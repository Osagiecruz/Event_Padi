// Reads text and faces from private ID and selfie images.
import { createRequire } from 'node:module';
import path from 'node:path';
import sharp from 'sharp';
import { getCloudinary, CLOUD_NAME } from './cloud.js';

const require = createRequire(import.meta.url);
const MODEL_URL = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.15/model';
const MAX_BYTES = 10 * 1024 * 1024;
// Blur limit. A sharp photo scores well above this; a blurry one scores near 0.
const MIN_SHARPNESS = 25;

export function parsePrivateRef(reference, uid) {
  const parts = String(reference || '').trim().split(':');
  if (parts.length < 5 || parts[0] !== 'cld' || parts[1] !== 'authenticated') return null;
  const resourceType = parts[2];
  const format = parts[3];
  const publicId = parts.slice(4).join(':');
  if (resourceType !== 'image') return null;
  if (!publicId.startsWith(`verification/${uid}/`)) return null;
  if (!/^(jpg|jpeg|png|webp)$/i.test(format || '')) return null;
  return { resourceType, format: format.toLowerCase(), publicId };
}

// Download a private image. Only the owner's own verification folder works.
export async function downloadPrivateImage(reference, uid) {
  const ref = parsePrivateRef(reference, uid);
  if (!ref) throw new Error('Use a JPG or PNG photo for your ID and liveness photos.');
  const expiresAt = Math.floor(Date.now() / 1000) + 180;
  const url = getCloudinary().utils.private_download_url(ref.publicId, ref.format, {
    type: 'authenticated',
    resource_type: 'image',
    expires_at: expiresAt,
  });
  const response = await fetch(url);
  if (!response.ok) throw new Error('Could not open the uploaded image. Upload it again.');
  const length = Number(response.headers.get('content-length') || 0);
  if (length > MAX_BYTES) throw new Error('That image is too large. Pick one under 10 MB.');
  const buffer = Buffer.from(await response.arrayBuffer());
  if (!buffer.length || buffer.length > MAX_BYTES) throw new Error('That image is empty or too large.');
  await checkImage(buffer);
  return buffer;
}

async function checkImage(buffer) {
  let meta;
  try {
    meta = await sharp(buffer).metadata();
  } catch {
    throw new Error('The uploaded file is not a valid photo. Use a JPG or PNG.');
  }
  if (!/^(jpeg|png|webp)$/.test(meta.format || '')) {
    throw new Error('Use a JPG or PNG photo.');
  }
  if (Math.min(meta.width || 0, meta.height || 0) < 200) {
    throw new Error('That photo is too small to check. Use a clearer, larger photo.');
  }
  const sharpness = await sharpnessScore(buffer);
  if (sharpness < MIN_SHARPNESS) {
    throw new Error('That photo looks blurry. Take a clearer photo in good light and try again.');
  }
}

// Measures how sharp an image is. It finds the edges (Laplacian) on a small
// grey copy and returns how much those edges vary. Blurry images score low.
export async function sharpnessScore(buffer) {
  const { data, info } = await sharp(buffer)
    .rotate()
    .resize({ width: 800, withoutEnlargement: true })
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  if (width < 3 || height < 3) return 0;
  let sum = 0;
  let sumSq = 0;
  let count = 0;
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const i = y * width + x;
      const lap = 4 * data[i] - data[i - 1] - data[i + 1] - data[i - width] - data[i + width];
      sum += lap;
      sumSq += lap * lap;
      count += 1;
    }
  }
  if (!count) return 0;
  const mean = sum / count;
  return sumSq / count - mean * mean;
}

// Improve the image for reading small text.
export async function readDocumentText(buffer) {
  const Tesseract = require('tesseract.js');
  const meta = await sharp(buffer).metadata();
  const width = Math.min(Math.max(meta.width || 1000, 1400), 2200);
  const image = await sharp(buffer)
    .rotate()
    .resize({ width })
    .grayscale()
    .normalize()
    .sharpen()
    .png()
    .toBuffer();
  const worker = await Tesseract.createWorker('eng', 1, { logger: () => {}, cachePath: '/tmp' });
  try {
    await worker.setParameters({ tessedit_pageseg_mode: Tesseract.PSM.AUTO });
    const { data } = await worker.recognize(image);
    return String(data?.text || '');
  } finally {
    await worker.terminate().catch(() => {});
  }
}

let modelsPromise = null;
let faceapiRef = null;

async function getFaceApi() {
  if (faceapiRef) return faceapiRef;
  const wasm = require('@tensorflow/tfjs-backend-wasm');
  // Node loads the wasm files from the package folder.
  if (wasm.setWasmPaths) {
    wasm.setWasmPaths(path.dirname(require.resolve('@tensorflow/tfjs-backend-wasm')) + path.sep);
  }
  faceapiRef = require('@vladmandic/face-api/dist/face-api.node-wasm.js');
  return faceapiRef;
}

async function loadModels() {
  if (!modelsPromise) {
    modelsPromise = (async () => {
      const faceapi = await getFaceApi();
      await faceapi.tf.setBackend('wasm');
      await faceapi.tf.ready();
      await faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL);
      await faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL);
      await faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL);
      return faceapi;
    })().catch((e) => {
      modelsPromise = null;
      throw e;
    });
  }
  return modelsPromise;
}

async function tensorFromImage(buffer, { maxSide = 700, normalise = false } = {}) {
  let image = sharp(buffer)
    .rotate()
    .resize({ width: maxSide, height: maxSide, fit: 'inside', withoutEnlargement: true })
    .removeAlpha();
  // Stretch the contrast. Warm or dim light hides the face from the detector.
  if (normalise) image = image.normalise();
  const { data, info } = await image.raw().toBuffer({ resolveWithObject: true });
  const faceapi = await getFaceApi();
  return faceapi.tf.tensor3d(new Uint8Array(data), [info.height, info.width, 3]);
}

// Several passes. The first pass is strict. Later passes use a larger copy,
// more contrast and a lower score so dim or turned faces are still found.
const DETECT_PASSES = [
  { inputSize: 608, threshold: 0.3, maxSide: 700, normalise: false },
  { inputSize: 800, threshold: 0.18, maxSide: 1000, normalise: true },
  { inputSize: 416, threshold: 0.15, maxSide: 1000, normalise: true },
];

async function detectFaces(buffer) {
  const faceapi = await loadModels();
  let best = null;
  let bestScore = 0;
  for (let i = 0; i < DETECT_PASSES.length; i += 1) {
    const pass = DETECT_PASSES[i];
    const tensor = await tensorFromImage(buffer, { maxSide: pass.maxSide, normalise: pass.normalise });
    let list;
    try {
      const options = new faceapi.TinyFaceDetectorOptions({
        inputSize: pass.inputSize,
        scoreThreshold: pass.threshold,
      });
      list = await faceapi
        .detectAllFaces(tensor, options)
        .withFaceLandmarks()
        .withFaceDescriptors();
    } finally {
      tensor.dispose();
    }
    if (!list.length) continue;
    const top = Math.max(...list.map((f) => f.detection.score));
    if (!best || top > bestScore) {
      best = list;
      bestScore = top;
    }
    // A confident face on the strict pass is enough. A weak hit is checked
    // again by the other passes so a wrong face does not win.
    if (i === 0 && top >= 0.4) break;
  }
  if (!best) return [];
  return best.sort((a, b) => b.detection.box.width - a.detection.box.width);
}

export async function faceFromId(buffer) {
  const list = await detectFaces(buffer);
  if (!list.length) return null;
  // The largest face is the holder. Smaller faces (ghost photos) are ignored.
  return list[0];
}

export async function faceFromSelfie(buffer, index = 0) {
  const label = `liveness photo ${index + 1} of 3`;
  const list = await detectFaces(buffer);
  // Only a strong match counts as a second person. Weak extra hits in dim
  // light are noise.
  const strong = list.filter((f) => f.detection.score >= 0.4);
  if (strong.length > 1) {
    return { error: `Only one person should be in ${label}.` };
  }
  if (!list.length) {
    return { error: `We could not see your face in ${label}. Keep your face in the frame and try again.` };
  }
  return { face: list[0] };
}

// How far the nose sits from the middle of the face outline. A turn of the
// head moves this value to one side.
export function yawValue(face) {
  const pts = face.landmarks.positions;
  const left = pts[0];
  const right = pts[16];
  const nose = pts[30];
  const span = Math.max(1, right.x - left.x);
  return (nose.x - left.x) / span;
}

export function faceDistance(faceA, faceB) {
  const faceapi = faceapiRef;
  return faceapi.euclideanDistance(faceA.descriptor, faceB.descriptor);
}

export function cloudConfigured() {
  return Boolean(CLOUD_NAME);
}
