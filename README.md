# EventPadi

EventPadi helps people discover events, join community groups and chat with each other before they go.

This repository now holds two apps that share one Firebase project:

| Folder | App | Stack | Status |
| --- | --- | --- | --- |
| `/` (root) | Web app | React 19 + Vite + Tailwind + Firebase | Functional, runs in the browser |
| `/mobile` | Mobile app (primary) | Expo SDK 58 + Expo Router + React Native + Firebase | Bundles for Android with Expo |

Both apps read the same collections in Firestore, so data created on one app appears on the other.

## What works

- **Accounts:** sign up, sign in, sign out, password reset, persistent session, edit name / city / bio. Google sign-in on the web (needs the provider enabled in Firebase).
- **Discover events:** search, filter by category, city, free events and online events. 10 starter events are built in and always stay upcoming.
- **Event details:** RSVP (reserve a spot), save to favourites, share, schedule, organizers, questions and answers.
- **Paid tickets:** an event with a price above zero has a **Buy ticket** button. The buyer pays on the Paystack checkout page, then the server checks the payment and saves the ticket with a Firebase service account (`payment` on the registration). Firestore rules do not let the app save or change a paid ticket, so a buyer cannot make a fake payment record. Free events keep the simple reserve button and are saved by the app. The built-in sample events stay free to reserve. Buyers cannot cancel a paid ticket, and the organizer dashboard shows paid ticket sales and a Paid mark next to each buyer.
- **QR ticket and door check-in:** everyone who is going has a **View ticket** button on the event page. The ticket page (web `/ticket/:eventId`, mobile ticket screen) shows a QR code, the attendee name, the event details and the ticket code. Free and paid tickets both work. The ticket is saved on the device, so it opens without internet at the door. The ticket QR code holds `ep1|eventId|uid|ticketCode`. A verified ticket code is random: the server makes the code for paid tickets and the app makes it for free reservations. On the web and in the mobile app, the organizer opens **Scan tickets** and points the camera at the QR code, or types the ticket text. The app checks the ticket code, marks the registration as checked in once, and shows live check-in counts on the organizer dashboard and the scan screen. An already checked-in ticket shows a warning. A ticket for another organizer's event is rejected. Only the organizer of the event can set `checkedInAt` and `checkedInBy`, or clear them again; Firestore rules block every other change to a registration.
- **Undo check-in:** a wrong scan can be reversed. On the scan screen (web and mobile), the result card has an **Undo check-in** button, and each row in **Recent check-ins** has **Undo**. The organizer dashboard also shows **Undo** next to a checked-in attendee. Undo clears `checkedInAt` and `checkedInBy`, so the same ticket can be scanned again. The registration and any payment stay the same.
- **Host an event:** create a real event that is saved to Firestore and visible to everyone.
- **Saved and RSVP lists:** on the mobile Profile tab and the web Profile page.
- **Notifications and reminders:** signed-in users get an in-app **Notifications** page (web `/notifications`, mobile bell on Home). It lists RSVP updates, chat requests and accepted chats, with an unread count on the bell. Users can turn on reminders for events they saved or RSVP'd to: one reminder 1 day before and one 1 hour before the event starts. On mobile these are local phone notifications scheduled with `expo-notifications`, so they fire even when the app is closed. On web they use the browser Notification API and show while EventPadi is open in the browser. After an RSVP or a paid ticket, the event page offers to add the event to Google Calendar or download an `.ics` file. Chat requests, accepted chats and new chat messages also create in-app notifications. On Android, a new chat message also sends a phone push through `/api/chat-push` (Firebase Cloud Messaging), so the other person sees it even when the app is closed or in the background. The push does not include the message text, because chat stays end-to-end encrypted. Phone push needs `google-services.json` from Firebase console (Android app `com.eventpadi.app`) in `mobile/`, and the same `FIREBASE_SERVICE_ACCOUNT` already used for paid tickets. Web reminders belong to the browser and show only while EventPadi is open; no email provider is used.
- **Community groups:** browse, search, join, leave and create groups. 6 starter groups are built in.
- **Chat:** real-time direct messages between EventPadi users. Direct messages are end-to-end encrypted (see below).
- **End-to-end encrypted chat:** each device makes an X25519 key pair. The private key stays on the device (browser storage on web, app storage on mobile) and is never sent to Firestore. The public key is saved in `users/{uid}.chatKeys.<deviceId>` when the user signs in. A message is locked on the sender's device with a random key (XSalsa20-Poly1305). That key is sealed for every device of both people in the chat. Firestore only holds the locked envelope (`enc`), the text field holds the placeholder `encrypted`, and the chat list shows `Encrypted message`. The receiver's device opens the message. A device without the right key shows **This message cannot be read on this device.** Older plain text messages still show. Messages can be up to 1200 characters. Both people must open the app once before a chat can start, so their device keys exist. Group chat is not encrypted. The mobile private key sits in app storage, not in a hardware keystore.
- **Public event pages:** anyone can view a published event on the web and mobile without signing in. Sign-in is asked only for reserve, save, chat and questions. Event discovery, community, chat, create-event and profile pages still need a signed-in user.
- **Account types:** at sign up a user picks **Event goer** or **Event organizer**. Only organizers can host events.
- **Organizer verification:** an organizer sends their ID photo, ID number, phone number and event evidence for review. Before the form submits, the server checks that the ID number, ID type and legal name match the document text. The organizer must also take 3 live front-camera photos (straight, left, right). The server checks the head turn and compares the live face with the ID photo. An admin verifies or rejects them with a note.
- **Event review:** every new event starts as **Pending review**. Only published events show in the public feed. The organizer follows the status in the organizer dashboard.
- **Event media:** organizers upload photos and videos for an event (or paste a link).
- **Attendee list and safer chat:** the event page lists who is going. Attendees of the same event can send a chat request. The other person must accept or decline before any reply is possible.
- **Organizer dashboard:** live attendee list per event, registration counts, check-in counts, ticket value and registration notifications. The **Scan tickets** button opens the check-in screen.
- **Light and dark mode:** toggle in the web header and on the mobile Profile tab.

## Review roles (admin)

To review organizer verifications and events, make an account an admin:

1. Firebase console → Firestore Database → `users` → open the user's document.
2. Change `role` from `attendee` or `organizer` to `admin` and save.
3. Open `/admin` on the web app with that account.

The mobile app shows no admin page; use the web app for reviews.

## Firebase setup (do this once)

The project `event-padi-6171c` is already wired in both apps (public client keys, overridable with env vars).

1. Open the [Firebase console](https://console.firebase.google.com/) → project `event-padi-6171c`.
2. **Authentication → Sign-in method:** enable **Email/Password**. Enable **Google** too if you want Google sign-in on the web. Add your Vercel domain under **Authorized domains**.
3. **Firestore Database:** make sure a database exists.
4. **Firestore rules:** paste the contents of [`firestore.rules`](./firestore.rules) into the Rules tab and publish. Or run:

   ```bash
   firebase deploy --only firestore:rules
   ```

   The rules in this repo are the new, stricter ones. They cover `users`, `events`, `registrations`, `notifications`, `discussions`, `groups` and `conversations`.
5. **Files (Cloudinary, free plan, no card):** Firebase Storage is no longer used. Event photos and videos upload to the Cloudinary cloud `hbsafm3p` with the unsigned preset `eventpadi_media`. Verification documents are private: a small server function in [`api/`](./api) signs the upload and gives the owner or an admin a short-lived link (5 minutes). The function needs these Vercel environment variables: `CLOUDINARY_CLOUD_NAME=hbsafm3p`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` (and optionally `FIREBASE_PROJECT_ID`). Never put the API secret in the app code. The old `storage.rules` file was removed.

6. **Paid tickets (Paystack + service account):** create a Paystack account and copy the **secret key** from Paystack dashboard → Settings → API Keys & Webhooks. Add it in Vercel → your project → Settings → Environment Variables as `PAYSTACK_SECRET_KEY`. Next, open Firebase console → Project settings → Service accounts → **Generate new private key**. Paste the whole JSON key text as `FIREBASE_SERVICE_ACCOUNT` in Vercel (or the same JSON saved as base64 text). The payment check uses this key to save the paid ticket in Firestore. Optionally add `APP_URL` (your public web address, for example `https://eventpadi.vercel.app`) for the return link. Redeploy the site after you add the keys. Never put the secret key or the service account key in the app code. The money goes to the Paystack account that owns the key. Paying organizers out is not part of this app yet.

After the first publish, publish `firestore.rules` again each time it changes. The current rules block app writes for paid events; the server saves paid tickets with the service account. The rules also let the event organizer set only the check-in fields on a registration (check in once, then undo once), let a participant ask again after a decline, and allow the locked `enc` envelope on chat messages. Publish them before you sell tickets, use door check-in or send encrypted chat messages.

## Run the web app

```bash
npm install
npm run dev       # http://localhost:3000
npm run build     # production build
npm run lint
```

Optional env overrides (see [.env.example](./.env.example)): `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`, `VITE_FIREBASE_MEASUREMENT_ID`, `VITE_CLOUDINARY_CLOUD_NAME`, `VITE_CLOUDINARY_UPLOAD_PRESET`, `VITE_API_BASE_URL`.

Deploying the web app to Vercel: framework preset **Vite**, build command `npm run build`, output directory `dist`. The functions in [`api/`](./api) deploy with the site and serve `/api/doc-upload-sign`, `/api/doc-link`, `/api/verify-organizer`, `/api/ticket-checkout`, `/api/ticket-verify` and `/api/chat-push`. Ticket checkout needs `PAYSTACK_SECRET_KEY`, and the payment check also needs `FIREBASE_SERVICE_ACCOUNT`, set in Vercel. The mobile app calls the same two ticket endpoints, so it needs `EXPO_PUBLIC_API_BASE_URL` set to the deployed site. The identity check uses `tesseract.js` for document text and `@vladmandic/face-api` with `sharp` for faces. It downloads the face models from a CDN, so the function needs internet access. `maxDuration` is 60 seconds. Private document upload only works after these functions are deployed with `CLOUDINARY_API_KEY` and `CLOUDINARY_API_SECRET` set in Vercel.

## Run the mobile app

```bash
cd mobile
npm install
npx expo start
```

Scan the QR code with **Expo Go** on your phone (Android or iOS). You can also use `npm run android` or `npm run ios` with an emulator.

- `npm run export` builds the Android JavaScript bundle (`expo export --platform android`) as a quick check.
- `npx expo install --fix` aligns packages with the Expo SDK version.
- Mobile env overrides (see [`mobile/.env.example`](./mobile/.env.example)): `EXPO_PUBLIC_FIREBASE_*`, `EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME`, `EXPO_PUBLIC_CLOUDINARY_UPLOAD_PRESET`, and `EXPO_PUBLIC_API_BASE_URL` (your deployed Vercel site URL, needed for private verification document uploads from the phone).

### Mobile screens

- **Welcome, Login, Sign up**
- **Tabs:** Home, Discover, Community, Chats, Profile
- **Event details**, **event chat**, **create event** (modal), **edit profile**, **ticket** (QR code, saved offline), **organizer ticket check-in** (camera scan + ticket text)

### Shipping the mobile app

Use EAS to build an installable app for the stores once you are ready:

```bash
cd mobile
npx eas-cli@latest build --platform android
```

EAS needs a free Expo account and app IDs. This was not run in this workspace.

### Android release signing

Release APKs are signed with the permanent EventPadi release key (alias `eventpadi-release`, RSA 2048, valid until 2054). Every future update must use this same key so it installs over the old version without uninstalling the app first. Version `1.5.2` is the first build signed with this key; older builds (including `1.5.1`) used the debug key, so remove the old app once before installing `1.5.2`.

Do not commit the keystore or its passwords. The build reads the key in one of two ways:

- **Local build:** `mobile/android/keystore.properties` and `mobile/android/app/eventpadi-release.keystore` (both ignored by Git).
- **Agent or CI build:** project secrets `EVENTPADI_KEYSTORE_BASE64` (base64 of the keystore), `EVENTPADI_KEYSTORE_PASSWORD`, `EVENTPADI_KEY_ALIAS` (`eventpadi-release`) and `EVENTPADI_KEY_PASSWORD`. `mobile/android/app/build.gradle` rebuilds the keystore in `mobile/android/app/build/release-signing/` at build time.

Back up the keystore and passwords in a safe place. If the key is lost, Android will not accept updates signed with a new key, and users must uninstall and install the app again.

Build the APK from `mobile/android`:

```bash
./gradlew :app:assembleRelease
```

Keep `versionName` and `versionCode` in sync in `mobile/app.json` and `mobile/android/app/build.gradle`, then copy the signed APK to `public/downloads/EventPadi-v<version>.apk`.

## Project structure (web)

```
src/
  App.jsx                 routes
  index.css               Tailwind entry
  theme.js                category colours
  context/AuthContext.jsx session + user profile
  lib/firebase.js         Firebase init (web)
  lib/api.js              Firestore reads/writes shared by both apps
  lib/catalog.js          starter events, groups, categories
  lib/format.js           date, price and time helpers
  lib/upload.js           Cloudinary uploads (public media, private documents)
  lib/qr.js               QR code encoder for tickets (no extra package)
  lib/ticketPass.js       Ticket text and random ticket codes (shared with mobile)
api/                      Vercel functions: doc-upload-sign, doc-link, verify-organizer,
                          ticket-checkout, ticket-verify
server/cloud.js           token check and Cloudinary helpers for api/
server/tickets.js         Paystack checkout, payment check, paid ticket save and event price helpers
server/firebaseAdmin.js   Firestore writes with the Firebase service account
server/idRules.js         ID number, name and document text rules
server/biometrics.js      OCR, face match and liveness pose checks
  Components/             Layout, Home, EventDiscovery, EventDetails, CreateEvent,
                          Community, ContactChat, Profile, Login, Signup, EventCard, ui
```

## Project structure (mobile)

```
mobile/src/
  app/                    Expo Router routes
    _layout.jsx           auth gate + stack
    index.jsx             welcome screen
    login.jsx / signup.jsx
    (tabs)/               home, discover, community, chats, profile
    event/[id].jsx        event details
    chat/[cid].jsx        event chat screen (accept / decline requests)
    create-event.jsx      create event modal (verified organizers only)
    organizer-verify.jsx  identity and event verification form
    organizer.jsx         organizer dashboard and notifications
    notifications.jsx     notifications list and event reminders
    scan.jsx              organizer QR ticket check-in (camera + ticket text)
    ticket/[eventId].jsx  attendee ticket with QR code, saved offline
  components/             ui helpers, EventCard
  context/AuthContext.jsx
  lib/                    firebase, api, catalog, format, qr, ticketPass
  theme.js
```

## Firestore data model

- `users/{uid}`: `displayName`, `email`, `city`, `bio`, `role` (`attendee` | `organizer` | `admin`), `organizerStatus` (`none` | `unverified` | `pending` | `verified` | `rejected`), `verification` (`legalName`, `phone`, `idType`, `idNumber`, `idDocumentUrl`, `organizationName`, `eventEvidence`, `eventEvidenceUrl`, `livenessUrls[]`, `check`, `submittedAt`), `verificationDecision`, `favoriteEventIds[]`, `rsvpEventIds[]`, `joinedGroupIds[]`, `chatKeys` (map of `deviceId` → public chat key)
- `events/{id}`: `title`, `category`, `emoji`, `dateISO`, `time`, `venue`, `city`, `description`, `price`, `isOnline`, `organizers[]`, `schedule[]`, `media[]` (`{type, url}`), `status` (`pending` | `published` | `rejected`), `reviewNote`, `createdBy`
- `registrations/{eventId__uid}`: `eventId`, `eventTitle`, `uid`, `userName`, `userEmail`, `status: 'going'`, `ticketCode` (random code in the ticket QR code), `createdAt`, and for paid tickets `payment` (`provider: 'paystack'`, `reference`, `amount` in naira, `currency: 'NGN'`, `status: 'paid'`, `channel`, `paidAt`). Door check-in adds `checkedInAt` and `checkedInBy` (the organizer's uid). Undo check-in clears both fields to `null`.
- `notifications/{id}`: `userId` (the receiver), `actorId`, `actorName`, `type` (`registration`, `chat_request`, `chat_accepted`, `chat_message`), `eventId`, `eventTitle`, `conversationId` (for chats), `message`, `read`, `createdAt`
- `groups/{id}`: `name`, `subtitle`, `description`, `emoji`, `category`, `rules[]`, `createdBy`
- `discussions/{id}`: `eventId`, `authorId`, `authorName`, `text`, `createdAt`
- `conversations/{eventId__uidA__uidB}`: `eventId`, `eventTitle`, `participants[2]`, `requestedBy`, `requestedByName`, `status` (`pending` | `accepted` | `declined`), `lastMessage`, `lastSenderId`, `updatedAt`
  - `messages/{id}`: `senderId`, `createdAt`, and `text` (plain text for older messages). Locked messages also have `enc` (`v`, `alg`, `n` nonce, `c` locked text, `k` map of `deviceId` → sealed key) and `text: 'encrypted'`.
- Files (Cloudinary): event media is a public HTTPS link from the `eventpadi_media` preset. Verification documents are stored as private `cld:authenticated:{resourceType}:{format}:{publicId}` references. Only the owner and admins can ask `/api/doc-link` for a link, and each link expires after 5 minutes.
