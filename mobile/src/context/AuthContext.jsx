import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { onAuthStateChanged, signOut as fbSignOut, updateProfile as fbUpdateProfile } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { ensureUserProfile, subscribeProfile, updateProfile, ensureChatKeyPublished } from '../lib/api';
import { removePushToken } from '../lib/push';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [initializing, setInitializing] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        try {
          await ensureUserProfile(currentUser);
          // Save this device's public chat key so others can lock messages for it.
          await ensureChatKeyPublished(currentUser.uid).catch(() => {});
        } catch (e) {
          // Profile can still be created on the next sign in.
        }
      } else {
        setProfile(null);
      }
      setInitializing(false);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!user) return undefined;
    return subscribeProfile(
      user.uid,
      (data) => {
        if (data) setProfile(data);
      },
      () => {}
    );
  }, [user]);

  const signOut = useCallback(async () => {
    if (user?.uid) await removePushToken(user.uid);
    await fbSignOut(auth);
  }, [user]);

  const saveProfile = useCallback(
    async (data) => {
      if (!user) return;
      await updateProfile(user.uid, data);
      if (data.displayName || data.photoURL) {
        try {
          const patch = {};
          if (data.displayName) patch.displayName = data.displayName;
          if (data.photoURL) patch.photoURL = data.photoURL;
          await fbUpdateProfile(user, patch);
        } catch (e) {
          // The Firestore profile is the source of truth in the app.
        }
      }
    },
    [user]
  );

  const displayName =
    profile?.displayName || user?.displayName || (user?.email ? user.email.split('@')[0] : '');

  return (
    <AuthContext.Provider
      value={{ user, profile, initializing, displayName, signOut, saveProfile }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
