import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, BadgeCheck, Camera, CheckCircle2, ShieldCheck, Upload } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { becomeOrganizer, submitOrganizerVerification } from '../lib/api';
import { uploadPrivateDoc, verifyOrganizerIdentity } from '../lib/upload';
import { Field, Notice } from './ui';
import LivenessCheck from './LivenessCheck';

const ID_TYPES = ['National ID card', 'International passport', "Driver's licence", 'Voter card'];

export default function OrganizerVerify() {
  const navigate = useNavigate();
  const { user, profile, displayName } = useAuth();
  const [form, setForm] = useState({
    legalName: '',
    phone: '',
    idType: ID_TYPES[0],
    idNumber: '',
    idDocumentUrl: '',
    organizationName: '',
    eventEvidence: '',
    eventEvidenceUrl: '',
  });
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState('');
  const [error, setError] = useState('');
  const [livenessUrls, setLivenessUrls] = useState([]);
  const [livenessPreviews, setLivenessPreviews] = useState([]);
  const [showLiveness, setShowLiveness] = useState(false);
  const [idPreview, setIdPreview] = useState('');

  useEffect(() => {
    if (profile) {
      setForm((p) => ({
        ...p,
        legalName: p.legalName || profile.displayName || displayName || '',
      }));
    }
  }, [profile, displayName]);

  const set = (key) => (e) => setForm((p) => ({ ...p, [key]: e.target.value }));
  const status = profile?.organizerStatus || 'none';
  const decision = profile?.verificationDecision;

  const upload = async (kind, file) => {
    if (!file) return;
    setError('');
    if (kind === 'id' && !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      return setError('Upload a JPG or PNG photo of the front of your ID. We need to read the photo and face on it.');
    }
    setUploading(kind);
    try {
      if (file.size > 10 * 1024 * 1024) throw new Error('That file is larger than 10 MB. Pick a smaller file.');
      const token = await user.getIdToken();
      const ref = await uploadPrivateDoc(token, file);
      setForm((p) => ({
        ...p,
        [kind === 'id' ? 'idDocumentUrl' : 'eventEvidenceUrl']: ref,
      }));
      if (kind === 'id') {
        if (idPreview) URL.revokeObjectURL(idPreview);
        setIdPreview(URL.createObjectURL(file));
      }
    } catch (err) {
      setError(err?.message || 'Could not upload the file. JPG and PNG photos up to 10 MB work best.');
    } finally {
      setUploading('');
    }
  };

  const finishLiveness = async (files) => {
    setShowLiveness(false);
    setError('');
    setUploading('liveness');
    try {
      const token = await user.getIdToken();
      const refs = [];
      for (const file of files) refs.push(await uploadPrivateDoc(token, file));
      livenessPreviews.forEach((url) => URL.revokeObjectURL(url));
      setLivenessUrls(refs);
      setLivenessPreviews(files.map((f) => URL.createObjectURL(f)));
    } catch (err) {
      setError(err?.message || 'Could not upload the liveness photos. Try again.');
    } finally {
      setUploading('');
    }
  };

  const clearLiveness = () => {
    livenessPreviews.forEach((url) => URL.revokeObjectURL(url));
    setLivenessUrls([]);
    setLivenessPreviews([]);
  };

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!form.legalName.trim()) return setError('Enter your full legal name.');
    if (!form.idNumber.trim()) return setError('Enter your ID number.');
    if (!form.idDocumentUrl.trim()) return setError('Upload a clear photo of the front of your ID.');
    if (!form.eventEvidence.trim()) return setError('Describe the event or events you plan to host.');
    if (!form.phone.trim()) return setError('Enter a phone number we can reach you on.');
    if (livenessUrls.length !== 3) return setError('Complete the liveness check before you send your details.');

    setBusy(true);
    let checks;
    try {
      const token = await user.getIdToken();
      checks = await verifyOrganizerIdentity(token, {
        legalName: form.legalName.trim(),
        idType: form.idType,
        idNumber: form.idNumber.trim(),
        idDocumentUrl: form.idDocumentUrl.trim(),
        livenessUrls,
      });
    } catch (err) {
      const reasons = Array.isArray(err?.reasons) ? err.reasons : [err?.message || 'Could not check your details. Try again.'];
      setError(reasons.slice(0, 3).join(' '));
      setBusy(false);
      return;
    }

    try {
      await submitOrganizerVerification(user.uid, {
        legalName: form.legalName.trim(),
        phone: form.phone.trim(),
        idType: form.idType,
        idNumber: form.idNumber.trim(),
        idDocumentUrl: form.idDocumentUrl.trim(),
        organizationName: form.organizationName.trim(),
        eventEvidence: form.eventEvidence.trim(),
        eventEvidenceUrl: form.eventEvidenceUrl.trim(),
        livenessUrls,
        check: checks,
      });
      clearLiveness();
      navigate('/profile');
    } catch (err) {
      setError(
        err?.code === 'permission-denied'
          ? 'We could not save your details because the request was refused. Make sure the latest Firestore rules are published, then try again.'
          : 'Your details passed the check, but we could not send them. Please try again.'
      );
    } finally {
      setBusy(false);
    }
  };

  const start = async () => {
    setError('');
    try {
      await becomeOrganizer(user.uid);
    } catch {
      setError('Could not start the verification. Please try again.');
    }
  };


  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-8">
      <Link to="/profile" className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-purple-600 mb-4">
        <ArrowLeft className="w-4 h-4" /> Back to profile
      </Link>
      <h1 className="text-3xl font-extrabold text-gray-900 mb-2 flex items-center gap-2">
        <ShieldCheck className="w-7 h-7 text-purple-600" /> Organizer verification
      </h1>
      <p className="text-gray-500 text-sm mb-6">
        We check every organizer before their events go live. Your details are only seen by the EventPadi review team. Documents are kept private and open with a short-lived link for you and the reviewer only.
      </p>

      <Notice type="error" message={error} onClose={() => setError('')} />

      {status === 'pending' ? (
        <div className="bg-white border border-gray-100 rounded-2xl p-6 text-sm text-gray-700">
          Your verification is under review. We will tell you when a decision is made. You can still edit your profile.
        </div>
      ) : null}

      {status === 'verified' ? (
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-6 flex items-start gap-3">
          <BadgeCheck className="w-6 h-6 text-emerald-600 flex-shrink-0" />
          <div>
            <p className="font-bold text-gray-900">You are a verified organizer.</p>
            <p className="text-sm text-gray-600 mt-1">You can now create events. Each new event is reviewed before it is published.</p>
            <Link to="/create-event" className="inline-block mt-3 bg-purple-600 hover:bg-purple-700 text-white px-4 py-2 rounded-xl text-sm font-semibold">
              Create an event
            </Link>
          </div>
        </div>
      ) : null}

      {status === 'none' && profile?.role !== 'organizer' ? (
        <div className="bg-white border border-gray-100 rounded-2xl p-6">
          <p className="text-gray-700 text-sm mb-4">
            Your account is an event goer account. Switch to an organizer account to verify your identity and host events.
          </p>
          <button onClick={start} className="bg-purple-600 hover:bg-purple-700 text-white px-5 py-2.5 rounded-xl font-semibold text-sm">
            Become an organizer
          </button>
        </div>
      ) : null}

      {status === 'rejected' && decision ? (
        <div className="bg-red-50 border border-red-200 rounded-2xl p-5 mb-5 text-sm text-red-700">
          <p className="font-bold">Your last verification was not approved.</p>
          {decision.note ? <p className="mt-1">Reviewer note: {decision.note}</p> : null}
          <p className="mt-2">Check your details below and send them again.</p>
        </div>
      ) : null}

      {(status === 'unverified' || status === 'rejected') ? (
        <form onSubmit={submit} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 sm:p-7 space-y-5">
          <h2 className="text-lg font-bold text-gray-900">1. Your identity</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Full legal name" value={form.legalName} onChange={set('legalName')} placeholder="As it appears on your ID" />
            <Field label="Phone number" value={form.phone} onChange={set('phone')} placeholder="e.g. 0801 234 5678" />
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="block text-sm font-medium text-gray-700 mb-1.5">ID type</span>
              <select
                value={form.idType}
                onChange={set('idType')}
                className="w-full px-3.5 py-2.5 border border-gray-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-purple-500"
              >
                {ID_TYPES.map((t) => <option key={t}>{t}</option>)}
              </select>
            </label>
            <Field label="ID number" value={form.idNumber} onChange={set('idNumber')} placeholder="Your ID document number" />
          </div>
          <div>
            <p className="text-sm font-medium text-gray-700 mb-1.5">ID document photo (front)</p>
            <label className="flex items-center gap-2 border border-dashed border-gray-300 rounded-xl px-4 py-3 cursor-pointer hover:border-purple-400 text-sm text-gray-600">
              <Upload className="w-4 h-4 text-purple-600" />
              {uploading === 'id' ? 'Uploading...' : form.idDocumentUrl ? 'Document added. Choose another photo' : 'Choose a JPG or PNG photo'}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => { upload('id', e.target.files?.[0]); e.target.value = ''; }}
              />
            </label>
            <p className="text-xs text-gray-500 mt-1.5">Use a clear JPG or PNG photo up to 10 MB. Blurry photos are not accepted. All four corners and your face must show.</p>
            {idPreview ? (
              <div className="mt-3 rounded-xl border border-gray-200 bg-gray-50 p-3">
                <img src={idPreview} alt="Uploaded ID document" className="w-full max-h-56 object-contain rounded-lg bg-white" />
                <p className="text-xs text-gray-500 mt-2">Check this photo. All four corners, your face and the ID number must be clear. Choose another photo above to change it.</p>
              </div>
            ) : null}
          </div>

          <h2 className="text-lg font-bold text-gray-900 pt-2">2. About your events</h2>
          <Field label="Organization or brand name (optional)" value={form.organizationName} onChange={set('organizationName')} placeholder="e.g. Lagos Creators Club" />
          <label className="block">
            <span className="block text-sm font-medium text-gray-700 mb-1.5">Tell us about the event you plan to host</span>
            <textarea
              rows={4}
              value={form.eventEvidence}
              onChange={set('eventEvidence')}
              placeholder="Event name, date, venue, what guests will do, and why you are the right person to host it."
              className="w-full px-3.5 py-2.5 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500 resize-none"
            />
          </label>
          <div>
            <p className="text-sm font-medium text-gray-700 mb-1.5">Evidence (optional): flyer, proposal, letter, or ticket page</p>
            <label className="flex items-center gap-2 border border-dashed border-gray-300 rounded-xl px-4 py-3 cursor-pointer hover:border-purple-400 text-sm text-gray-600">
              <Upload className="w-4 h-4 text-purple-600" />
              {uploading === 'evidence' ? 'Uploading...' : form.eventEvidenceUrl ? 'Evidence added. Choose another file' : 'Choose a photo or PDF'}
              <input
                type="file"
                accept="image/*,application/pdf"
                className="hidden"
                onChange={(e) => { upload('evidence', e.target.files?.[0]); e.target.value = ''; }}
              />
            </label>
          </div>

          <h2 className="text-lg font-bold text-gray-900 pt-2">3. Liveness check</h2>
          <p className="text-sm text-gray-600">
            Take 3 live photos with your front camera. Look straight, then turn your head a little to the left, then a little to the right. Do not turn to a full side view. Keep your whole face in the frame. We check that the same person is on your ID photo.
          </p>
          {livenessUrls.length === 3 ? (
            <div className="border border-emerald-200 bg-emerald-50 rounded-xl p-4">
              <p className="text-sm font-semibold text-emerald-800 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" /> Liveness photos added
              </p>
              <div className="flex gap-2 mt-3">
                {livenessPreviews.map((url, i) => (
                  <img key={url} src={url} alt={`Liveness photo ${i + 1}`} className="w-16 h-16 rounded-lg object-cover border border-emerald-200" />
                ))}
              </div>
              <button
                type="button"
                onClick={() => { clearLiveness(); setShowLiveness(true); }}
                disabled={uploading !== '' || busy}
                className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-purple-700 hover:text-purple-800 disabled:opacity-50"
              >
                <Camera className="w-4 h-4" /> Start the liveness check again
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShowLiveness(true)}
              disabled={uploading !== '' || busy}
              className="w-full inline-flex items-center justify-center gap-2 border border-purple-300 text-purple-700 hover:bg-purple-50 disabled:opacity-60 py-3 rounded-xl font-semibold text-sm"
            >
              <Camera className="w-4 h-4" />
              {uploading === 'liveness' ? 'Uploading liveness photos...' : 'Start liveness check'}
            </button>
          )}
          {showLiveness ? <LivenessCheck onComplete={finishLiveness} onClose={() => setShowLiveness(false)} /> : null}

          <button
            type="submit"
            disabled={busy || uploading !== ''}
            className="w-full bg-purple-600 hover:bg-purple-700 disabled:bg-purple-300 text-white py-3 rounded-xl font-semibold"
          >
            {busy ? 'Checking your ID and liveness...' : 'Send for review'}
          </button>
          <p className="text-xs text-gray-500">
            By sending this you confirm the details are true. False details can lead to a removed account.
          </p>
        </form>
      ) : null}
    </div>
  );
}
