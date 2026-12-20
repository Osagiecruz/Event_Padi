import {
  collection,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  addDoc,
  onSnapshot,
  query,
  where,
  arrayUnion,
  arrayRemove,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from './firebase';
import { SEED_EVENTS, SEED_GROUPS } from './catalog';
import { toDate } from './format';

/* ---------------- Roles ---------------- */

export function isAdminProfile(profile) {
  return profile?.role === 'admin';
}

export function isOrganizerProfile(profile) {
  return profile?.role === 'organizer' || profile?.role === 'admin';
}

export function isVerifiedOrganizer(profile) {
  return (profile?.role === 'organizer' && profile?.organizerStatus === 'verified') || profile?.role === 'admin';
}

export const ORGANIZER_STATUS_LABEL = {
  none: '',
  unverified: 'Not verified',
  pending: 'Under review',
  verified: 'Verified',
  rejected: 'Not approved',
};

export const EVENT_STATUS_LABEL = {
  pending: 'Pending review',
  published: 'Published',
  rejected: 'Not approved',
};

/* ---------------- Users ---------------- */

export async function ensureUserProfile(user, role = 'attendee') {
  if (!user) return;
  const ref = doc(db, 'users', user.uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    const fallbackName = user.email ? user.email.split('@')[0] : 'EventPadi user';
    const organizer = role === 'organizer';
    await setDoc(ref, {
      displayName: user.displayName || fallbackName,
      email: user.email || '',
      photoURL: user.photoURL || '',
      bio: '',
      city: '',
      role: organizer ? 'organizer' : 'attendee',
      organizerStatus: organizer ? 'unverified' : 'none',
      verification: null,
      favoriteEventIds: [],
      rsvpEventIds: [],
      joinedGroupIds: [],
      createdAt: serverTimestamp(),
    });
  }
}

export function subscribeProfile(uid, onChange, onError) {
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => onChange(snap.exists() ? { uid: snap.id, ...snap.data() } : null),
    (err) => onError && onError(err)
  );
}

export async function updateProfile(uid, data) {
  await updateDoc(doc(db, 'users', uid), data);
}

export async function toggleListField(uid, field, value, add) {
  await updateDoc(doc(db, 'users', uid), {
    [field]: add ? arrayUnion(value) : arrayRemove(value),
  });
}

// A goer can ask to become an organizer. They must still verify their identity.
export async function becomeOrganizer(uid) {
  await updateDoc(doc(db, 'users', uid), { role: 'organizer', organizerStatus: 'unverified' });
}

export async function submitOrganizerVerification(uid, data) {
  await updateDoc(doc(db, 'users', uid), {
    role: 'organizer',
    organizerStatus: 'pending',
    verification: { ...data, submittedAt: new Date().toISOString() },
  });
}

/* ---------------- Events ---------------- */

function mapCustomEvent(id, data) {
  return {
    id,
    source: 'custom',
    title: data.title || 'Untitled event',
    category: data.category || 'Community',
    emoji: data.emoji || '🎉',
    dateISO: data.dateISO || new Date().toISOString(),
    time: data.time || '',
    venue: data.venue || '',
    city: data.city || 'Lagos',
    description: data.description || '',
    price: Number(data.price) || 0,
    attendees: 1,
    tag: data.tag || 'New',
    isOnline: !!data.isOnline,
    organizers: data.organizers || [{ name: data.organizerName || 'EventPadi organizer', role: 'Organizer' }],
    schedule: data.schedule || [],
    media: Array.isArray(data.media) ? data.media : [],
    status: data.status || 'published',
    reviewNote: data.reviewNote || '',
    createdBy: data.createdBy || '',
    createdAt: data.createdAt || null,
  };
}

export function eventLocation(event) {
  if (event.isOnline) return 'Online event';
  return [event.venue, event.city].filter(Boolean).join(', ');
}

// Published events for everyone, plus the signed in user's own pending or
// rejected events so they can follow the review.
export function subscribeEvents(onChange, onError, uid) {
  return onSnapshot(
    collection(db, 'events'),
    (snap) => {
      const custom = snap.docs
        .map((d) => mapCustomEvent(d.id, d.data()))
        .filter((e) => e.status === 'published' || (uid && e.createdBy === uid));
      const all = [...SEED_EVENTS, ...custom].sort(
        (a, b) => new Date(a.dateISO).getTime() - new Date(b.dateISO).getTime()
      );
      onChange(all);
    },
    (err) => {
      if (onError) onError(err);
      onChange([...SEED_EVENTS]);
    }
  );
}

// Admin: all custom events that still wait for a decision.
export function subscribePendingEvents(onChange) {
  return onSnapshot(
    collection(db, 'events'),
    (snap) => {
      const list = snap.docs
        .map((d) => mapCustomEvent(d.id, d.data()))
        .filter((e) => e.status === 'pending');
      onChange(list);
    },
    () => onChange([])
  );
}

export function subscribePendingOrganizers(onChange) {
  const q = query(collection(db, 'users'), where('organizerStatus', '==', 'pending'));
  return onSnapshot(
    q,
    (snap) => onChange(snap.docs.map((d) => ({ uid: d.id, ...d.data() }))),
    () => onChange([])
  );
}

export async function createEvent(uid, organizerName, data) {
  const docRef = await addDoc(collection(db, 'events'), {
    title: data.title,
    category: data.category,
    emoji: data.emoji || '🎉',
    dateISO: data.dateISO,
    time: data.time,
    venue: data.venue,
    city: data.city,
    description: data.description,
    price: Number(data.price) || 0,
    isOnline: !!data.isOnline,
    tag: data.tag || 'New',
    organizerName,
    organizers: [{ name: organizerName, role: 'Organizer' }],
    schedule: data.schedule || [],
    media: data.media || [],
    status: 'pending',
    reviewNote: '',
    createdBy: uid,
    createdAt: serverTimestamp(),
  });
  return docRef.id;
}

export async function adminReviewEvent(eventId, adminUid, approve, note = '') {
  await updateDoc(doc(db, 'events', eventId), {
    status: approve ? 'published' : 'rejected',
    reviewNote: note,
    reviewedBy: adminUid,
    reviewedAt: serverTimestamp(),
  });
}

export async function adminReviewOrganizer(uid, adminUid, approve, note = '') {
  await updateDoc(doc(db, 'users', uid), {
    organizerStatus: approve ? 'verified' : 'rejected',
    verificationDecision: { approved: approve, note, reviewedBy: adminUid, reviewedAt: new Date().toISOString() },
  });
}

/* ---------------- Registrations (who is going) ---------------- */

export function registrationId(eventId, uid) {
  return `${eventId}__${uid}`;
}

export async function registerForEvent(event, user, name) {
  const uid = user.uid;
  const displayName = name || user.displayName || (user.email ? user.email.split('@')[0] : 'EventPadi user');
  await setDoc(doc(db, 'registrations', registrationId(event.id, uid)), {
    eventId: event.id,
    eventTitle: event.title || '',
    uid,
    userName: displayName,
    userEmail: user.email || '',
    status: 'going',
    createdAt: serverTimestamp(),
  });
  await toggleListField(uid, 'rsvpEventIds', event.id, true);
  if (event.createdBy && event.createdBy !== uid) {
    try {
      await addDoc(collection(db, 'notifications'), {
        userId: event.createdBy,
        actorId: uid,
        actorName: displayName,
        type: 'registration',
        eventId: event.id,
        eventTitle: event.title || '',
        message: `${displayName} reserved a spot for ${event.title}.`,
        read: false,
        createdAt: serverTimestamp(),
      });
    } catch {
      // The registration is saved. A missed notification is not fatal.
    }
  }
}

export async function cancelRegistration(event, uid) {
  try {
    await deleteDoc(doc(db, 'registrations', registrationId(event.id, uid)));
  } catch {
    // The doc may not exist for older reservations.
  }
  await toggleListField(uid, 'rsvpEventIds', event.id, false);
}

export function subscribeAttendees(eventId, onChange) {
  const q = query(collection(db, 'registrations'), where('eventId', '==', eventId));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => {
          const data = d.data();
          return { id: d.id, ...data, createdAt: toDate(data.createdAt) };
        })
        .sort((a, b) => (a.createdAt?.getTime() || 0) - (b.createdAt?.getTime() || 0));
      onChange(list);
    },
    () => onChange([])
  );
}

export function subscribeOrganizerRegistrations(eventIds, onChange) {
  const ids = (eventIds || []).slice(0, 30);
  if (!ids.length) {
    onChange([]);
    return () => {};
  }
  const q = query(collection(db, 'registrations'), where('eventId', 'in', ids));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => {
          const data = d.data();
          return { id: d.id, ...data, createdAt: toDate(data.createdAt) };
        })
        .sort((a, b) => (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0));
      onChange(list);
    },
    () => onChange([])
  );
}

/* ---------------- Notifications ---------------- */

export function subscribeNotifications(uid, onChange) {
  const q = query(collection(db, 'notifications'), where('userId', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => {
          const data = d.data();
          return { id: d.id, ...data, createdAt: toDate(data.createdAt) };
        })
        .sort((a, b) => (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0));
      onChange(list);
    },
    () => onChange([])
  );
}

export async function markNotificationRead(id) {
  await updateDoc(doc(db, 'notifications', id), { read: true });
}

/* ---------------- Discussions (event Q&A) ---------------- */

export function subscribeDiscussions(eventId, onChange) {
  const q = query(collection(db, 'discussions'), where('eventId', '==', eventId));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => {
          const data = d.data();
          return { id: d.id, ...data, createdAt: toDate(data.createdAt) };
        })
        .sort((a, b) => (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0));
      onChange(list);
    },
    () => onChange([])
  );
}

export async function postDiscussion(eventId, user, text) {
  await addDoc(collection(db, 'discussions'), {
    eventId,
    authorId: user.uid,
    authorName: user.displayName || 'EventPadi user',
    text,
    createdAt: serverTimestamp(),
  });
}

/* ---------------- Groups ---------------- */

export function subscribeGroups(onChange) {
  return onSnapshot(
    collection(db, 'groups'),
    (snap) => {
      const custom = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          source: 'custom',
          name: data.name || 'Untitled group',
          subtitle: data.subtitle || '',
          description: data.description || '',
          emoji: data.emoji || '👥',
          memberCount: 1,
          category: data.category || 'Community',
          rules: data.rules || ['Be respectful', 'No spam'],
          createdBy: data.createdBy || '',
          createdAt: toDate(data.createdAt),
        };
      });
      onChange([...SEED_GROUPS, ...custom]);
    },
    () => onChange([...SEED_GROUPS])
  );
}

export async function createGroup(uid, authorName, data) {
  const ref = await addDoc(collection(db, 'groups'), {
    name: data.name,
    subtitle: data.subtitle,
    description: data.description,
    emoji: data.emoji || '👥',
    category: data.category || 'Community',
    rules: data.rules || ['Be respectful', 'No spam'],
    createdBy: uid,
    createdByName: authorName,
    createdAt: serverTimestamp(),
  });
  return ref.id;
}

/* ---------------- Chat (attendees of the same event only) ---------------- */

export function conversationId(eventId, uidA, uidB) {
  return `${eventId}__${[uidA, uidB].sort().join('__')}`;
}

export function subscribeUsers(onChange) {
  return onSnapshot(
    collection(db, 'users'),
    (snap) => {
      onChange(snap.docs.map((d) => ({ uid: d.id, ...d.data() })));
    },
    () => onChange([])
  );
}

// Open a chat about one event. The other user must accept the request first.
export async function requestConversation(event, fromUid, toUid, fromName = '') {
  const cid = conversationId(event.id, fromUid, toUid);
  const ref = doc(db, 'conversations', cid);
  const snap = await getDoc(ref);
  if (snap.exists()) {
    const data = snap.data();
    if (data.status === 'declined') {
      await updateDoc(ref, {
        status: 'pending',
        requestedBy: fromUid,
        requestedByName: fromName,
        updatedAt: serverTimestamp(),
      });
    }
    return cid;
  }
  await setDoc(ref, {
    eventId: event.id,
    eventTitle: event.title || '',
    participants: [fromUid, toUid],
    requestedBy: fromUid,
    requestedByName: fromName,
    status: 'pending',
    lastMessage: '',
    lastSenderId: '',
    updatedAt: serverTimestamp(),
    createdAt: serverTimestamp(),
  });
  return cid;
}

export async function respondToRequest(cid, accept) {
  await updateDoc(doc(db, 'conversations', cid), {
    status: accept ? 'accepted' : 'declined',
    respondedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export function subscribeConversation(cid, onChange) {
  return onSnapshot(
    doc(db, 'conversations', cid),
    (snap) => onChange(snap.exists() ? { id: snap.id, ...snap.data() } : null),
    () => onChange(null)
  );
}

export function subscribeConversations(uid, onChange) {
  const q = query(collection(db, 'conversations'), where('participants', 'array-contains', uid));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            ...data,
            updatedAt: toDate(data.updatedAt),
            createdAt: toDate(data.createdAt),
          };
        })
        .sort((a, b) => (b.updatedAt?.getTime() || 0) - (a.updatedAt?.getTime() || 0));
      onChange(list);
    },
    () => onChange([])
  );
}

export function subscribeMessages(cid, onChange) {
  return onSnapshot(
    collection(db, 'conversations', cid, 'messages'),
    (snap) => {
      const list = snap.docs
        .map((d) => {
          const data = d.data();
          return { id: d.id, ...data, createdAt: toDate(data.createdAt) };
        })
        .sort((a, b) => (a.createdAt?.getTime() || 0) - (b.createdAt?.getTime() || 0));
      onChange(list);
    },
    () => onChange([])
  );
}

export async function sendMessage(cid, senderId, text) {
  const trimmed = text.trim();
  if (!trimmed) return;
  await addDoc(collection(db, 'conversations', cid, 'messages'), {
    senderId,
    text: trimmed,
    createdAt: serverTimestamp(),
  });
  await updateDoc(doc(db, 'conversations', cid), {
    lastMessage: trimmed,
    lastSenderId: senderId,
    updatedAt: serverTimestamp(),
  });
}

/* ---------------- Auth error helper ---------------- */

export function authErrorMessage(error) {
  switch (error?.code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password. Please try again.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try logging in instead.';
    case 'auth/weak-password':
      return 'Password is too weak. Use at least 6 characters.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/network-request-failed':
      return 'Network error. Check your connection and try again.';
    case 'auth/user-disabled':
      return 'This account has been disabled.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Sign in was cancelled.';
    case 'auth/account-exists-with-different-credential':
      return 'This email is linked to a different sign in method.';
    default:
      return 'Something went wrong. Please try again.';
  }
}
