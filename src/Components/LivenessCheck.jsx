import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Check, RotateCcw, X } from 'lucide-react';

const STEPS = [
  { title: 'Look straight at the camera', tip: 'Keep your whole face inside the frame.' },
  { title: 'Turn your head a little to the left', tip: 'Do not turn to a full side view. Keep your face in the frame.' },
  { title: 'Turn your head a little to the right', tip: 'Do not turn to a full side view. Keep your face in the frame.' },
];

// Asks for three live camera photos. The photos are taken here, so the user
// cannot pick an old image from their gallery.
export default function LivenessCheck({ onComplete, onClose }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [step, setStep] = useState(0);
  const [ready, setReady] = useState(false);
  const [shots, setShots] = useState([]);
  const [error, setError] = useState('');
  const [starting, setStarting] = useState(false);
  const [busy, setBusy] = useState(false);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setReady(false);
  }, []);

  useEffect(() => () => stopCamera(), [stopCamera]);

  const startCamera = async () => {
    setError('');
    setStarting(true);
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('This browser cannot open the camera. Use a phone or a newer browser.');
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 720 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setReady(true);
    } catch (err) {
      const denied = err?.name === 'NotAllowedError' || err?.name === 'SecurityError';
      setError(denied ? 'Allow camera access in your browser to do the liveness check.' : (err?.message || 'Could not open the camera.'));
    } finally {
      setStarting(false);
    }
  };

  const capture = () => {
    if (!ready || busy) return;
    const video = videoRef.current;
    if (!video || !video.videoWidth) return setError('The camera is still loading. Wait a moment and try again.');
    setBusy(true);
    setError('');
    const size = Math.min(video.videoWidth, video.videoHeight, 800);
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const sx = (video.videoWidth - size) / 2;
    const sy = (video.videoHeight - size) / 2;
    ctx.translate(size, 0);
    ctx.scale(-1, 1); // match the mirrored preview
    ctx.drawImage(video, sx, sy, size, size, 0, 0, size, size);
    canvas.toBlob((blob) => {
      setBusy(false);
      if (!blob) return setError('Could not take the photo. Try again.');
      const file = new File([blob], `liveness-${step + 1}.jpg`, { type: 'image/jpeg' });
      const next = [...shots, { file, preview: URL.createObjectURL(blob) }];
      setShots(next);
      if (next.length === STEPS.length) {
        stopCamera();
        onComplete(next.map((s) => s.file));
      } else {
        setStep(next.length);
      }
    }, 'image/jpeg', 0.85);
  };

  const restart = () => {
    shots.forEach((s) => URL.revokeObjectURL(s.preview));
    setShots([]);
    setStep(0);
    setError('');
    startCamera();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-xl">
        <div className="flex items-start justify-between gap-3 mb-3">
          <div>
            <h2 className="text-lg font-extrabold text-gray-900">Liveness check</h2>
            <p className="text-xs text-gray-500 mt-0.5">Step {Math.min(step + 1, 3)} of 3. Use the front camera in good light.</p>
          </div>
          <button
            type="button"
            onClick={() => { stopCamera(); onClose(); }}
            className="text-gray-400 hover:text-gray-700"
            aria-label="Close liveness check"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error ? <p className="text-sm text-red-600 bg-red-50 rounded-xl px-3 py-2 mb-3">{error}</p> : null}

        <div className="relative rounded-2xl overflow-hidden bg-black aspect-square mb-3">
          <video ref={videoRef} muted playsInline className="w-full h-full object-cover -scale-x-100" />
          {!ready ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center text-white/90 px-6 text-center">
              <Camera className="w-8 h-8 mb-2" />
              <p className="text-sm">Your camera preview will show here.</p>
            </div>
          ) : null}
          {shots.length ? (
            <div className="absolute left-2 bottom-2 flex gap-1.5">
              {shots.map((s, i) => (
                <img key={s.preview} src={s.preview} alt={`Liveness step ${i + 1}`} className="w-10 h-10 rounded-lg border-2 border-white object-cover" />
              ))}
            </div>
          ) : null}
        </div>

        {shots.length < STEPS.length ? (
          <div className="bg-purple-50 border border-purple-100 rounded-xl px-3.5 py-3 mb-3">
            <p className="font-bold text-gray-900 text-sm">{STEPS[step].title}</p>
            <p className="text-xs text-gray-600 mt-0.5">{STEPS[step].tip}</p>
          </div>
        ) : null}

        <div className="flex gap-2">
          {!ready ? (
            <button
              type="button"
              onClick={startCamera}
              disabled={starting}
              className="flex-1 inline-flex items-center justify-center gap-2 bg-purple-600 hover:bg-purple-700 disabled:bg-purple-300 text-white py-3 rounded-xl font-semibold text-sm"
            >
              <Camera className="w-4 h-4" /> {starting ? 'Opening camera...' : 'Open front camera'}
            </button>
          ) : (
            <button
              type="button"
              onClick={capture}
              disabled={busy}
              className="flex-1 inline-flex items-center justify-center gap-2 bg-purple-600 hover:bg-purple-700 disabled:bg-purple-300 text-white py-3 rounded-xl font-semibold text-sm"
            >
              <Camera className="w-4 h-4" /> {busy ? 'Taking photo...' : `Take photo (${step + 1} of 3)`}
            </button>
          )}
          {shots.length ? (
            <button type="button" onClick={restart} className="px-3 rounded-xl border border-gray-300 text-gray-600 hover:bg-gray-50" aria-label="Start again">
              <RotateCcw className="w-4 h-4" />
            </button>
          ) : null}
        </div>
        <p className="text-[11px] text-gray-500 mt-3 flex items-start gap-1.5">
          <Check className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0 mt-0.5" />
          We compare your live photos with the photo on your ID. These photos stay private.
        </p>
      </div>
    </div>
  );
}
