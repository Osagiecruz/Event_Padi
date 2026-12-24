import {
  collection,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  addDoc,
  collectionGroup,
  onSnapshot,
  query,
  where,
  arrayUnion,
  arrayRemove,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from './firebase';
import { SEED_EVENTS, SEED_GROUPS, coverFor } from './catalog';
import { toDate } from './format';
import { makeTicketCode } from './ticketPass';
import {
  ENCRYPTED_TEXT,
  MAX_MESSAGE_LENGTH,
  ensureChatDevice,
  encryptForDevices,
  decryptEnvelope,
  deviceKeysFromMap,
} from './chatCrypto';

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

// The role picked on the sign-up screen. AuthProvider also calls
// ensureUserProfile when auth state changes, so this makes sure the sign-up
// role is not replaced by the default "attendee" role.
let pendingSignupRole = '';
let pendingSignupInterests = [];

export function setSignupRole(role) {
  pendingSignupRole = role === 'organizer' ? 'organizer' : 'attendee';
}

// Interests and hobbies picked on the sign-up screen. They are saved on the
// new profile so the home feed can put matching events first.
export function setSignupInterests(interests) {
  pendingSignupInterests = Array.isArray(interests) ? interests.filter(Boolean).slice(0, 20) : [];
}

export function clearSignupRole() {
  pendingSignupRole = '';
  pendingSignupInterests = [];
}

export async function ensureUserProfile(user, role = 'attendee') {
  if (!user) return;
  const ref = doc(db, 'users', user.uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    const wanted = pendingSignupRole || role;
    const wantedInterests = pendingSignupInterests;
    pendingSignupRole = '';
    pendingSignupInterests = [];
    const fallbackName = user.email ? user.email.split('@')[0] : 'EventPadi user';
    const organizer = wanted === 'organizer';
    await setDoc(ref, {
      displayName: user.displayName || fallbackName,
      email: user.email || '',
      photoURL: user.photoURL || '',
      bio: '',
      city: '',
      interests: wantedInterests,
      role: organizer ? 'organizer' : 'attendee',
      organizerStatus: organizer ? 'unverified' : 'none',
      verification: null,
      favoriteEventIds: [],
      rsvpEventIds: [],
      joinedGroupIds: [],
      createdAt: serverTimestamp(),
    });
  } else if (pendingSignupRole || pendingSignupInterests.length) {
    // The profile was made with the default role before sign-up finished.
    const wanted = pendingSignupRole;
    const interests = pendingSignupInterests;
    pendingSignupRole = '';
    pendingSignupInterests = [];
    const patch = {};
    if (wanted === 'organizer' && snap.data()?.role === 'attendee') {
      patch.role = 'organizer';
      patch.organizerStatus = 'unverified';
    }
    if (interests.length) patch.interests = interests;
    if (Object.keys(patch).length) await updateDoc(ref, patch);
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
  const media = Array.isArray(data.media) ? data.media : [];
  const firstImage = media.find((m) => m && m.type === 'image' && (m.url || m.uri));
  const category = data.category || 'Community';
  return {
    id,
    source: 'custom',
    title: data.title || 'Untitled event',
    category,
    coverImage: data.coverImage || firstImage?.url || firstImage?.uri || coverFor(category),
    dateISO: data.dateISO || new Date().toISOString(),
    time: data.time || '',
    venue: data.venue || '',
    city: data.city || 'Lagos',
    description: data.description || '',
    price: Number(data.price) || 0,
    tag: data.tag || 'New',
    isOnline: !!data.isOnline,
    organizers: data.organizers || [{ name: data.organizerName || 'EventPadi organizer', role: 'Organizer' }],
    schedule: data.schedule || [],
    media,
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
  const media = data.media || [];
  const firstImage = media.find((m) => m && m.type === 'image' && (m.url || m.uri));
  const category = data.category || 'Community';
  const docRef = await addDoc(collection(db, 'events'), {
    title: data.title,
    category,
    coverImage: data.coverImage || firstImage?.url || firstImage?.uri || coverFor(category),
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
    media,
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

// Free events only. Paid tickets are saved by the server (api/ticket-verify.js).
export async function registerForEvent(event, user, name, userPhoto = '') {
  const uid = user.uid;
  const displayName = name || user.displayName || (user.email ? user.email.split('@')[0] : 'EventPadi user');
  const data = {
    eventId: event.id,
    eventTitle: event.title || '',
    uid,
    userName: displayName,
    userEmail: user.email || '',
    userPhoto: userPhoto || user.photoURL || '',
    status: 'going',
    ticketCode: makeTicketCode(),
    createdAt: serverTimestamp(),
  };
  await setDoc(doc(db, 'registrations', registrationId(event.id, uid)), data);
  await toggleListField(uid, 'rsvpEventIds', event.id, true);
  if (event.createdBy && event.createdBy !== uid) {
    try {
      await addDoc(collection(db, 'notifications'), {
        userId: event.createdBy,
        actorId: uid,
        actorName: displayName,
        actorPhoto: userPhoto || user.photoURL || '',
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

// One registration document for the signed in user and one event.
export function subscribeRegistration(eventId, uid, onChange) {
  if (!eventId || !uid) return () => {};
  return onSnapshot(
    doc(db, 'registrations', registrationId(eventId, uid)),
    (snap) => {
      if (!snap.exists()) return onChange(null);
      const data = snap.data();
      return onChange({
        id: snap.id,
        ...data,
        createdAt: toDate(data.createdAt),
        checkedInAt: toDate(data.checkedInAt),
      });
    },
    () => {}
  );
}

// Read one registration for the organizer check-in screen.
export async function getRegistration(eventId, uid) {
  const snap = await getDoc(doc(db, 'registrations', registrationId(eventId, uid)));
  if (!snap.exists()) return null;
  const data = snap.data();
  return {
    id: snap.id,
    ...data,
    createdAt: toDate(data.createdAt),
    checkedInAt: toDate(data.checkedInAt),
  };
}

// The organizer marks one attendee as checked in at the door.
export async function checkInRegistration(eventId, uid, organizerUid) {
  await updateDoc(doc(db, 'registrations', registrationId(eventId, uid)), {
    checkedInAt: serverTimestamp(),
    checkedInBy: organizerUid,
  });
}

// The organizer reverses a wrong check-in. The registration stays.
export async function undoCheckInRegistration(eventId, uid) {
  await updateDoc(doc(db, 'registrations', registrationId(eventId, uid)), {
    checkedInAt: null,
    checkedInBy: null,
  });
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
          return {
            id: d.id,
            ...data,
            createdAt: toDate(data.createdAt),
            checkedInAt: toDate(data.checkedInAt),
          };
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

export async function postDiscussion(eventId, user, text, authorPhoto = '') {
  await addDoc(collection(db, 'discussions'), {
    eventId,
    authorId: user.uid,
    authorName: user.displayName || 'EventPadi user',
    authorPhoto: authorPhoto || user.photoURL || '',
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
          category: data.category || 'Community',
          coverImage: data.coverImage || coverFor(data.category),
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
  const category = data.category || 'Community';
  const ref = await addDoc(collection(db, 'groups'), {
    name: data.name,
    subtitle: data.subtitle,
    description: data.description,
    category,
    coverImage: data.coverImage || coverFor(category),
    rules: data.rules || ['Be respectful', 'No spam'],
    createdBy: uid,
    createdByName: authorName,
    createdAt: serverTimestamp(),
  });
  return ref.id;
}


/* ---------------- Group membership and group chat ---------------- */

export async function joinGroup(gid, uid, profile = {}) {
  const name = profile.displayName || profile.name || 'EventPadi user';
  await setDoc(doc(db, 'groups', gid, 'members', uid), {
    uid,
    name,
    photoURL: profile.photoURL || '',
    joinedAt: serverTimestamp(),
  });
  await toggleListField(uid, 'joinedGroupIds', gid, true);
}

export async function leaveGroup(gid, uid) {
  try {
    await deleteDoc(doc(db, 'groups', gid, 'members', uid));
  } catch {
    // The member doc may not exist for older memberships.
  }
  await toggleListField(uid, 'joinedGroupIds', gid, false);
}

// Keeps the member list in sync when a user joined before this feature existed.
export async function ensureGroupMember(gid, uid, profile = {}) {
  const ref = doc(db, 'groups', gid, 'members', uid);
  const snap = await getDoc(ref);
  if (snap.exists()) return;
  const name = profile.displayName || profile.name || 'EventPadi user';
  await setDoc(ref, {
    uid,
    name,
    photoURL: profile.photoURL || '',
    joinedAt: serverTimestamp(),
  });
}

export function subscribeGroupMembers(gid, onChange) {
  return onSnapshot(
    collection(db, 'groups', gid, 'members'),
    (snap) => {
      const list = snap.docs
        .map((d) => {
          const data = d.data();
          return { id: d.id, uid: data.uid || d.id, ...data, joinedAt: toDate(data.joinedAt) };
        })
        .sort((a, b) => (a.joinedAt?.getTime() || 0) - (b.joinedAt?.getTime() || 0));
      onChange(list);
    },
    () => onChange([])
  );
}

// Real member counts for every group, taken from the members collection.
export function subscribeGroupMemberCounts(onChange) {
  return onSnapshot(
    collectionGroup(db, 'members'),
    (snap) => {
      const counts = {};
      snap.docs.forEach((d) => {
        const gid = d.ref.parent.parent?.id;
        if (!gid) return;
        counts[gid] = (counts[gid] || 0) + 1;
      });
      onChange(counts);
    },
    () => onChange({})
  );
}

export function subscribeGroupMessages(gid, onChange) {
  return onSnapshot(
    collection(db, 'groups', gid, 'messages'),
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

export async function sendGroupMessage(gid, user, text, senderPhoto = '') {
  const trimmed = text.trim();
  if (!trimmed) return;
  await addDoc(collection(db, 'groups', gid, 'messages'), {
    senderId: user.uid,
    senderName: user.displayName || 'EventPadi user',
    senderPhoto: senderPhoto || user.photoURL || '',
    text: trimmed,
    createdAt: serverTimestamp(),
  });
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

// Save this device's public chat key on the user profile. Runs on sign in.
export async function ensureChatKeyPublished(uid) {
  if (!uid) return null;
  const device = await ensureChatDevice();
  const snap = await getDoc(doc(db, 'users', uid));
  const keys = (snap.exists() && snap.data()?.chatKeys) || {};
  if (keys[device.deviceId] !== device.public) {
    await updateDoc(doc(db, 'users', uid), { [`chatKeys.${device.deviceId}`]: device.public });
  }
  return device;
}

// Open a chat about one event. The other user must accept the request first.
// The rules refuse a read of a chat that does not exist yet, so a failed read
// means "no chat yet" and the create below starts one.
// Write one in-app notification for another user. Never blocks the main action.
// The rules allow this only when actorId is the signed in user and userId differs.
async function notifyUser({
  userId,
  actorId,
  actorName = '',
  actorPhoto = '',
  type,
  message,
  eventId = '',
  eventTitle = '',
  conversationId = '',
}) {
  if (!userId || !actorId || userId === actorId) return;
  try {
    await addDoc(collection(db, 'notifications'), {
      userId,
      actorId,
      actorName,
      actorPhoto,
      type,
      message,
      eventId,
      eventTitle,
      conversationId,
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch {
    // The main action is saved. A missed in-app notification is not fatal.
  }
}

export async function requestConversation(event, fromUid, toUid, fromName = '') {
  const cid = conversationId(event.id, fromUid, toUid);
  const ref = doc(db, 'conversations', cid);
  let data = null;
  let notify = false;
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) data = snap.data();
  } catch {
    data = null;
  }

  const tellOther = () =>
    notifyUser({
      userId: toUid,
      actorId: fromUid,
      actorName: fromName,
      type: 'chat_request',
      message: `${fromName || 'Someone'} wants to chat about ${event.title || 'an event'}.`,
      eventId: event.id,
      eventTitle: event.title || '',
      conversationId: cid,
    });

  if (data) {
    if (data.status === 'declined') {
      // Try again. The person who asks now becomes the requester.
      const patch = { status: 'pending', updatedAt: serverTimestamp() };
      if (data.requestedBy !== fromUid) {
        patch.requestedBy = fromUid;
        patch.requestedByName = fromName || '';
      }
      await updateDoc(ref, patch);
      notify = true;
    }
    if (notify) await tellOther();
    return cid;
  }

  try {
    await setDoc(ref, {
      eventId: event.id,
      eventTitle: event.title || '',
      participants: [fromUid, toUid],
      requestedBy: fromUid,
      requestedByName: fromName || '',
      status: 'pending',
      lastMessage: '',
      lastSenderId: '',
      updatedAt: serverTimestamp(),
      createdAt: serverTimestamp(),
    });
    notify = true;
  } catch (err) {
    // Someone may have started the same chat at the same time. Use that one.
    let again = null;
    try {
      const snap = await getDoc(ref);
      if (snap.exists()) again = snap.data();
    } catch {
      again = null;
    }
    if (!again) throw err;
    if (again.status === 'declined') {
      await updateDoc(ref, {
        status: 'pending',
        requestedBy: fromUid,
        requestedByName: fromName || '',
        updatedAt: serverTimestamp(),
      });
      notify = true;
    }
  }
  if (notify) await tellOther();
  return cid;
}

// Answer a chat request. `me` is the user who answers: { uid, name, photo }.
// On accept, the requester gets an in-app notification.
export async function respondToRequest(cid, accept, me = {}) {
  let convo = null;
  try {
    const snap = await getDoc(doc(db, 'conversations', cid));
    if (snap.exists()) convo = snap.data();
  } catch {
    convo = null;
  }
  await updateDoc(doc(db, 'conversations', cid), {
    status: accept ? 'accepted' : 'declined',
    respondedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  if (accept && convo && convo.status === 'pending' && convo.requestedBy && me.uid) {
    await notifyUser({
      userId: convo.requestedBy,
      actorId: me.uid,
      actorName: me.name || '',
      actorPhoto: me.photo || '',
      type: 'chat_accepted',
      message: `${me.name || 'Someone'} accepted your chat request${convo.eventTitle ? ` about ${convo.eventTitle}` : ''}.`,
      eventId: convo.eventId || '',
      eventTitle: convo.eventTitle || '',
      conversationId: cid,
    });
  }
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

// Messages with an `enc` envelope are locked. This device opens them.
// Older plain text messages are shown as they are.
export function subscribeMessages(cid, onChange) {
  return onSnapshot(
    collection(db, 'conversations', cid, 'messages'),
    async (snap) => {
      const list = await Promise.all(
        snap.docs.map(async (d) => {
          const data = d.data();
          if (!data.enc) {
            return { id: d.id, ...data, locked: false, createdAt: toDate(data.createdAt) };
          }
          const plain = await decryptEnvelope(data.enc);
          return {
            id: d.id,
            ...data,
            text: plain == null ? '' : plain,
            locked: plain == null,
            createdAt: toDate(data.createdAt),
          };
        })
      );
      list.sort((a, b) => (a.createdAt?.getTime() || 0) - (b.createdAt?.getTime() || 0));
      onChange(list);
    },
    () => onChange([])
  );
}

// The text is locked on this device before it is saved. Firestore only gets
// the locked envelope, so nobody else can read the message.
// Sends a chat message. options may hold { pushToken, apiBase } so the other
// person also gets a phone push notification. Push failures never block a send.
export async function sendMessage(cid, senderId, text, options = {}) {
  const trimmed = String(text || '').trim();
  if (!trimmed) return;
  if (trimmed.length > MAX_MESSAGE_LENGTH) {
    const err = new Error(`Messages can be up to ${MAX_MESSAGE_LENGTH} characters.`);
    err.code = 'chat/too-long';
    throw err;
  }
  const convoSnap = await getDoc(doc(db, 'conversations', cid));
  if (!convoSnap.exists()) {
    const err = new Error('Chat not found.');
    err.code = 'chat/not-found';
    throw err;
  }
  const convoData = convoSnap.data() || {};
  const participants = convoData.participants || [];
  const otherUid = participants.find((p) => p !== senderId);
  if (!otherUid) {
    const err = new Error('Chat not found.');
    err.code = 'chat/not-found';
    throw err;
  }
  await ensureChatKeyPublished(senderId).catch(() => {});
  const [mySnap, otherSnap] = await Promise.all([
    getDoc(doc(db, 'users', senderId)),
    getDoc(doc(db, 'users', otherUid)),
  ]);
  const myData = mySnap.exists() ? mySnap.data() : null;
  const myName = myData?.displayName || (myData?.email ? myData.email.split('@')[0] : '') || 'Someone';
  const myPhoto = myData?.photoURL || '';
  const myKeys = deviceKeysFromMap(myData?.chatKeys);
  const otherKeys = deviceKeysFromMap(otherSnap.exists() ? otherSnap.data()?.chatKeys : null);
  if (myKeys.length === 0 || otherKeys.length === 0) {
    const err = new Error(
      'This chat is not locked yet. Ask the other person to open EventPadi, then try again.'
    );
    err.code = 'chat/no-key';
    throw err;
  }
  const allKeys = [...myKeys, ...otherKeys];
  const enc = await encryptForDevices(trimmed, allKeys);
  if (!enc || !enc.c || Object.keys(enc.k).length === 0) {
    const err = new Error('Could not lock your message. Please try again.');
    err.code = 'chat/encrypt-failed';
    throw err;
  }
  await addDoc(collection(db, 'conversations', cid, 'messages'), {
    senderId,
    text: ENCRYPTED_TEXT,
    enc,
    createdAt: serverTimestamp(),
  });
  await updateDoc(doc(db, 'conversations', cid), {
    lastMessage: 'Encrypted message',
    lastSenderId: senderId,
    updatedAt: serverTimestamp(),
  });

  // In-app notification for the other person.
  await notifyUser({
    userId: otherUid,
    actorId: senderId,
    actorName: myName,
    actorPhoto: myPhoto,
    type: 'chat_message',
    message: `${myName} sent you a message${convoData.eventTitle ? ` about ${convoData.eventTitle}` : ''}.`,
    eventId: convoData.eventId || '',
    eventTitle: convoData.eventTitle || '',
    conversationId: cid,
  });

  // Phone push for the other person. The message text stays encrypted; the
  // push only says who sent it. Needs the server function /api/chat-push.
  if (options.pushToken) {
    try {
      await fetch(`${String(options.apiBase || '').replace(/\/+$/, '')}/api/chat-push`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${options.pushToken}` },
        body: JSON.stringify({ conversationId: cid }),
      });
    } catch {
      // A missed push is not fatal. The message is already saved.
    }
  }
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
