import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

// Same Firebase project as the mobile app. These values are public client keys.
export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyDvOulnr6SCDJsB7K2XGcTFXKS9jvlGyzM',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'event-padi-6171c.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'event-padi-6171c',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'event-padi-6171c.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '532035885254',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:532035885254:web:9741864ffffd9f9412dfc7',
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || 'G-BNRG99CD88',
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const googleProvider = new GoogleAuthProvider();
export default app;
