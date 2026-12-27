import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  GoogleAuthProvider,
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { OperationType, auth, db, handleFirestoreError } from '../lib/firebase';
import { ADMIN_EMAIL, VALIDATION_LIMITS } from '../lib/validation';

interface FirebaseContextValue {
  user: User | null;
  isAdmin: boolean;
  authReady: boolean;
  authLoading: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<User | null>;
  logOut: () => Promise<void>;
  clearAuthError: () => void;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

async function syncUserProfile(currentUser: User): Promise<void> {
  if (!currentUser.emailVerified || !currentUser.email) return;
  const userPath = `users/${currentUser.uid}`;
  const userRef = doc(db, 'users', currentUser.uid);
  const displayName = (currentUser.displayName || currentUser.email.split('@')[0] || 'Client')
    .trim()
    .slice(0, VALIDATION_LIMITS.displayName.max);
  const email = currentUser.email.trim().slice(0, VALIDATION_LIMITS.email.max);

  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        uid: currentUser.uid,
        displayName,
        email,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existingData = snap.data();
      if (existingData.displayName !== displayName || existingData.email !== email) {
        await updateDoc(userRef, {
          displayName,
          email,
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export function FirebaseProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        void syncUserProfile(nextUser).catch(() => {
          // Logged via handleFirestoreError
        });
      }
    });
    return unsubscribe;
  }, []);

  const isAdmin = Boolean(
    user?.emailVerified &&
      user.email &&
      user.email.toLowerCase() === ADMIN_EMAIL
  );

  const signInWithGoogle = async (): Promise<User | null> => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const result = await signInWithPopup(auth, provider);
      await syncUserProfile(result.user);
      return result.user;
    } catch (error) {
      const message =
        error instanceof Error && error.message.includes('popup-closed-by-user')
          ? 'Sign-in cancelled. Please try again when ready.'
          : 'Unable to sign in with Google right now. Please allow popups and try again.';
      setAuthError(message);
      return null;
    } finally {
      setAuthLoading(false);
    }
  };

  const logOut = async (): Promise<void> => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signOut(auth);
    } finally {
      setAuthLoading(false);
    }
  };

  return (
    <FirebaseContext.Provider
      value={{
        user,
        isAdmin,
        authReady,
        authLoading,
        authError,
        signInWithGoogle,
        logOut,
        clearAuthError: () => setAuthError(null),
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
}

export function useFirebase(): FirebaseContextValue {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebase must be used inside FirebaseProvider');
  }
  return ctx;
}
