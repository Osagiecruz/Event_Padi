import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { ArrowLeft, Megaphone, Upload, Trash2, ShieldAlert, Clock, Image as ImageIcon } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { createEvent, isVerifiedOrganizer, ORGANIZER_STATUS_LABEL } from '../lib/api';
import { uploadEventMedia } from '../lib/upload';
import { CATEGORIES, CITIES } from '../lib/catalog';
import { Chip, Field, Notice } from './ui';

const CATEGORY_OPTIONS = CATEGORIES.filter((c) => c.name !== 'All');
const CITY_OPTIONS = CITIES.filter((c) => c !== 'All Cities' && c !== 'Online');
const EMOJIS = ['🎉', '🎶', '💻', '🎨', '🍲', '⚽', '🚀', '🧘', '🎬', '📚'];

function dateInput(date) {
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${m}-${d}`;
}

function inDays(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return dateInput(d);
}

export default function CreateEvent() {
  const navigate = useNavigate();
  const { user, profile, displayName } = useAuth();
  const [form, setForm] = useState({
    title: '',
    category: 'Community',
    emoji: '🎉',
    date: inDays(7),
    time: '6:00 PM - 9:00 PM',
    venue: '',
    city: 'Lagos',
    price: '',
    description: '',
    isOnline: false,
  });
  const [media, setMedia] = useState([]);
  const [mediaUrl, setMediaUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const set = (key, value) => setForm((p) => ({ ...p, [key]: value }));
  const verified = isVerifiedOrganizer(profile);

  if (!verified) {
    const status = profile?.organizerStatus || 'none';
    const organizer = profile?.role === 'organizer' || profile?.role === 'admin';
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-8">
        <Link to="/event-discovery" className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-purple-600 mb-4">
          <ArrowLeft className="w-4 h-4" /> Back to events
        </Link>
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-7">
          <div className="w-12 h-12 rounded-2xl bg-purple-50 flex items-center justify-center mb-4">
            <ShieldAlert className="w-6 h-6 text-purple-600" />
          </div>
          <h1 className="text-2xl font-extrabold text-gray-900 mb-2">Only verified organizers can host events</h1>
          {!organizer ? (
            <p className="text-gray-600 text-sm">
              Your account is an event goer account. Switch to an organizer account and verify your identity to host events.
            </p>
          ) : status === 'pending' ? (
            <p className="text-gray-600 text-sm flex items-start gap-2">
              <Clock className="w-4 h-4 mt-0.5 flex-shrink-0" />
              Your verification is under review. You can create events as soon as it is approved.
            </p>
          ) : status === 'rejected' ? (
            <p className="text-gray-600 text-sm">
              Your last verification was not approved. Check the reviewer note on the verification page and send your details again.
            </p>
          ) : (
            <p className="text-gray-600 text-sm">
              Verify your identity and tell us about the events you plan to host. After approval you can create events, and every event is reviewed before it goes live.
            </p>
          )}
          <Link
            to="/organizer-verify"
            className="inline-block mt-5 bg-purple-600 hover:bg-purple-700 text-white px-5 py-2.5 rounded-xl font-semibold text-sm"
          >
            {organizer ? (status === 'unverified' ? 'Start verification' : 'Open verification') : 'Become an organizer'}
          </Link>
          {organizer && status !== 'none' ? (
            <p className="text-xs text-gray-500 mt-3">Current status: {ORGANIZER_STATUS_LABEL[status] || status}</p>
          ) : null}
        </div>
      </div>
    );
  }

  const addFiles = async (fileList) => {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    setError('');
    setUploading(true);
    try {
      for (const file of files) {
        const isImage = file.type.startsWith('image/');
        const isVideo = file.type.startsWith('video/');
        if (!isImage && !isVideo) {
          setError(`${file.name} is not a photo or a video.`);
          continue;
        }
        if (isImage && file.size > 10 * 1024 * 1024) {
          setError(`${file.name} is larger than 10 MB.`);
          continue;
        }
        if (isVideo && file.size > 100 * 1024 * 1024) {
          setError(`${file.name} is larger than 100 MB.`);
          continue;
        }
        const url = await uploadEventMedia(file);
        setMedia((list) => [...list, { type: isVideo ? 'video' : 'image', url }]);
      }
    } catch {
      setError('Upload failed. Add a media link instead, or try a smaller file.');
    } finally {
      setUploading(false);
    }
  };

  const addMediaLink = () => {
    const url = mediaUrl.trim();
    if (!/^https?:\/\//i.test(url)) return setError('Paste a full link that starts with http.');
    const isVideo = /\.(mp4|mov|webm)(\?|$)/i.test(url) || /youtube\.com|youtu\.be|vimeo\.com/i.test(url);
    setMedia((list) => [...list, { type: isVideo ? 'video' : 'image', url }]);
    setMediaUrl('');
    setError('');
  };

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!form.title.trim()) return setError('Give your event a title.');
    if (!form.isOnline && !form.venue.trim()) return setError('Add a venue, or mark the event as online.');
    if (!form.date) return setError('Choose a date.');

    const parsed = new Date(`${form.date}T18:00:00`);
    if (Number.isNaN(parsed.getTime())) return setError('That date is not valid.');
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (parsed < today) return setError('Choose a date from today onward.');
    if (form.price !== '' && (Number.isNaN(Number(form.price)) || Number(form.price) < 0)) {
      return setError('Price must be a positive number, or leave it empty for a free event.');
    }
    if (!form.description.trim()) return setError('Add a description of at least one sentence.');

    setBusy(true);
    try {
      const id = await createEvent(user.uid, displayName || user.email || 'EventPadi organizer', {
        title: form.title.trim(),
        category: form.category,
        emoji: form.emoji,
        dateISO: parsed.toISOString(),
        time: form.time.trim(),
        venue: form.isOnline ? 'Online event' : form.venue.trim(),
        city: form.isOnline ? 'Online' : form.city,
        price: form.price ? Number(form.price) : 0,
        description: form.description.trim(),
        isOnline: form.isOnline,
        media,
      });
      navigate(`/event-details/${id}`);
    } catch {
      setError('Could not create the event. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-8">
      <Link to="/organizer" className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-purple-600 mb-4">
        <ArrowLeft className="w-4 h-4" /> Organizer dashboard
      </Link>
      <h1 className="text-3xl font-extrabold text-gray-900 mb-2">Host an event</h1>
      <p className="text-gray-500 text-sm mb-6">
        Your event goes to our review team first. It appears for everyone once it is approved.
      </p>

      <form onSubmit={submit} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 sm:p-7 space-y-5">
        <Notice type="error" message={error} onClose={() => setError('')} />

        <Field
          label="Event title"
          placeholder="e.g. Lagos Game Night"
          value={form.title}
          onChange={(e) => set('title', e.target.value)}
        />

        <div>
          <p className="text-sm font-medium text-gray-700 mb-2">Category</p>
          <div className="flex flex-wrap gap-2">
            {CATEGORY_OPTIONS.map((c) => (
              <Chip key={c.name} type="button" active={form.category === c.name} onClick={() => set('category', c.name)}>
                {c.name}
              </Chip>
            ))}
          </div>
        </div>

        <div>
          <p className="text-sm font-medium text-gray-700 mb-2">Event icon</p>
          <div className="flex flex-wrap gap-2">
            {EMOJIS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => set('emoji', emoji)}
                className={`w-11 h-11 rounded-xl border text-xl ${
                  form.emoji === emoji ? 'border-purple-600 bg-purple-50' : 'border-gray-200 bg-white hover:border-purple-300'
                }`}
              >
                {emoji}
              </button>
            ))}
          </div>
        </div>

        <label className="flex items-center justify-between gap-3 border border-gray-200 rounded-xl px-4 py-3 cursor-pointer">
          <span>
            <span className="block text-sm font-medium text-gray-800">Online event</span>
            <span className="block text-xs text-gray-500">People join remotely</span>
          </span>
          <input
            type="checkbox"
            checked={form.isOnline}
            onChange={(e) => set('isOnline', e.target.checked)}
            className="w-5 h-5 accent-purple-600"
          />
        </label>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <Field
              label="Date"
              type="date"
              min={dateInput(new Date())}
              value={form.date}
              onChange={(e) => set('date', e.target.value)}
            />
            <div className="flex flex-wrap gap-2 mt-2">
              <Chip type="button" onClick={() => set('date', inDays(1))}>Tomorrow</Chip>
              <Chip type="button" onClick={() => set('date', inDays(3))}>In 3 days</Chip>
              <Chip type="button" onClick={() => set('date', inDays(7))}>Next week</Chip>
            </div>
          </div>
          <Field
            label="Time"
            placeholder="e.g. 6:00 PM - 9:00 PM"
            value={form.time}
            onChange={(e) => set('time', e.target.value)}
          />
        </div>

        {!form.isOnline ? (
          <div className="grid sm:grid-cols-2 gap-4">
            <Field
              label="Venue"
              placeholder="e.g. Yaba Innovation Hub"
              value={form.venue}
              onChange={(e) => set('venue', e.target.value)}
            />
            <label className="block">
              <span className="block text-sm font-medium text-gray-700 mb-1.5">City</span>
              <select
                value={form.city}
                onChange={(e) => set('city', e.target.value)}
                className="w-full px-3.5 py-2.5 border border-gray-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-purple-500"
              >
                {CITY_OPTIONS.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
          </div>
        ) : null}

        <Field
          label="Ticket price (₦) — leave empty for free"
          type="number"
          min="0"
          placeholder="0"
          value={form.price}
          onChange={(e) => set('price', e.target.value)}
        />

        <label className="block">
          <span className="block text-sm font-medium text-gray-700 mb-1.5">Description</span>
          <textarea
            rows={5}
            value={form.description}
            onChange={(e) => set('description', e.target.value)}
            placeholder="What will happen at your event?"
            className="w-full px-3.5 py-2.5 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500 resize-none"
          />
        </label>

        {/* Media */}
        <div>
          <p className="text-sm font-medium text-gray-700 mb-1.5">Photos and videos</p>
          <p className="text-xs text-gray-500 mb-2">
            Show attendees what to expect. Images up to 10 MB, videos up to 100 MB.
          </p>
          <label className="flex items-center justify-center gap-2 border border-dashed border-gray-300 rounded-xl px-4 py-4 cursor-pointer hover:border-purple-400 text-sm font-medium text-purple-700">
            <Upload className="w-4 h-4" />
            {uploading ? 'Uploading...' : 'Upload photos or videos'}
            <input
              type="file"
              accept="image/*,video/*"
              multiple
              className="hidden"
              onChange={(e) => {
                addFiles(e.target.files);
                e.target.value = '';
              }}
            />
          </label>
          <div className="flex gap-2 mt-2">
            <input
              value={mediaUrl}
              onChange={(e) => setMediaUrl(e.target.value)}
              placeholder="Or paste an image or video link (https://...)"
              className="flex-1 px-3.5 py-2.5 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
            <button
              type="button"
              onClick={addMediaLink}
              className="px-4 py-2.5 rounded-xl border border-purple-600 text-purple-700 text-sm font-semibold hover:bg-purple-50"
            >
              Add link
            </button>
          </div>
          {media.length ? (
            <div className="grid grid-cols-3 gap-2 mt-3">
              {media.map((item, i) => (
                <div key={`${item.url}-${i}`} className="relative rounded-xl overflow-hidden border border-gray-200 bg-gray-50 aspect-video">
                  {item.type === 'video' ? (
                    <video src={item.url} className="w-full h-full object-cover" muted playsInline preload="metadata" />
                  ) : (
                    <img src={item.url} alt="Event media" className="w-full h-full object-cover" />
                  )}
                  <button
                    type="button"
                    onClick={() => setMedia((list) => list.filter((_, index) => index !== i))}
                    className="absolute top-1 right-1 w-7 h-7 rounded-full bg-black/60 text-white flex items-center justify-center"
                    aria-label="Remove media"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-gray-400 mt-2 flex items-center gap-1">
              <ImageIcon className="w-3.5 h-3.5" /> No media added yet.
            </p>
          )}
        </div>

        <div className="bg-purple-50 border border-purple-100 rounded-xl p-3 text-xs text-gray-600 flex items-start gap-2">
          <Clock className="w-4 h-4 text-purple-600 flex-shrink-0 mt-0.5" />
          After you submit, the review team checks the event. You can follow its status in your organizer dashboard.
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <button
            type="submit"
            disabled={busy || uploading}
            className="flex-1 inline-flex items-center justify-center gap-2 bg-purple-600 hover:bg-purple-700 disabled:bg-purple-300 text-white py-3 rounded-xl font-semibold"
          >
            <Megaphone className="w-4 h-4" /> {busy ? 'Submitting...' : 'Submit for review'}
          </button>
          <Link
            to="/organizer"
            className="flex-1 text-center border border-gray-300 hover:bg-gray-50 text-gray-700 py-3 rounded-xl font-semibold"
          >
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}
