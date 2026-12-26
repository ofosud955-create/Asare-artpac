import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
} from './firebase';

export const DEVELOPER_EMAIL = 'ofosud955@gmail.com';

export const STUDIO_FOCUS_OPTIONS = [
  'River Stone',
  'Aged Bark',
  'Wind Sand',
  'Cotton Paper',
  'Forest Moss',
  'Water Ripples',
  'Mixed Studies',
] as const;

export type StudioFocus = (typeof STUDIO_FOCUS_OPTIONS)[number];

export interface PublicProfile {
  uid: string;
  displayName: string;
  bio?: string;
  photoUrl?: string;
  studioFocus: StudioFocus;
}

interface AuthContextValue {
  user: User | null;
  profile: PublicProfile | null;
  avatarSrc: string | null;
  isDeveloper: boolean;
  authReady: boolean;
  authError: string | null;
  isSigningIn: boolean;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  saveProfile: (next: {
    displayName: string;
    bio: string;
    studioFocus: StudioFocus;
    photoUrl?: string;
  }) => Promise<void>;
  setLocalAvatar: (dataUrl: string | null) => void;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function sanitizeDisplayName(raw: string | null | undefined): string {
  const cleaned = (raw || 'Artist').trim().replace(/\s+/g, ' ');
  if (cleaned.length < 2) return 'Artist';
  return cleaned.slice(0, 60);
}

function sanitizeHttpsUrl(raw: string | undefined | null): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (!trimmed.startsWith('https://')) return '';
  return trimmed.slice(0, 500);
}

function localAvatarKey(uid: string): string {
  return `graine_avatar_${uid}`;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [localAvatarDataUrl, setLocalAvatarDataUrl] = useState<string | null>(null);
  const [isDeveloper, setIsDeveloper] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);

  const ensureAccountRecords = useCallback(async (firebaseUser: User) => {
    const uid = firebaseUser.uid;
    const publicPath = `users/${uid}/public/profile`;
    const privatePath = `users/${uid}/private/info`;
    const publicRef = doc(db, 'users', uid, 'public', 'profile');
    const privateRef = doc(db, 'users', uid, 'private', 'info');

    try {
      const savedLocal = localStorage.getItem(localAvatarKey(uid));
      setLocalAvatarDataUrl(savedLocal || null);
    } catch {
      setLocalAvatarDataUrl(null);
    }

    try {
      const publicSnap = await getDoc(publicRef);
      if (publicSnap.exists()) {
        const data = publicSnap.data();
        setProfile({
          uid: data.uid,
          displayName: data.displayName,
          bio: data.bio || '',
          photoUrl: data.photoUrl || '',
          studioFocus: data.studioFocus as StudioFocus,
        });
      } else {
        const initialName = sanitizeDisplayName(
          firebaseUser.displayName || firebaseUser.email?.split('@')[0],
        );
        const initialPhotoUrl = sanitizeHttpsUrl(firebaseUser.photoURL);
        const newProfile = {
          uid,
          displayName: initialName,
          bio: '',
          ...(initialPhotoUrl ? { photoUrl: initialPhotoUrl } : {}),
          studioFocus: 'Mixed Studies' as StudioFocus,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        await setDoc(publicRef, newProfile);
        setProfile({
          uid,
          displayName: initialName,
          bio: '',
          photoUrl: initialPhotoUrl,
          studioFocus: 'Mixed Studies',
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, publicPath);
    }

    if (firebaseUser.email) {
      try {
        const privateSnap = await getDoc(privateRef);
        if (!privateSnap.exists()) {
          await setDoc(privateRef, {
            uid,
            email: firebaseUser.email.slice(0, 180),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, privatePath);
      }
    }

    if (firebaseUser.emailVerified && firebaseUser.email === DEVELOPER_EMAIL) {
      setIsDeveloper(true);
    } else if (firebaseUser.emailVerified) {
      try {
        const adminSnap = await getDoc(doc(db, 'admins', uid));
        setIsDeveloper(adminSnap.exists());
      } catch {
        setIsDeveloper(false);
      }
    } else {
      setIsDeveloper(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        void ensureAccountRecords(firebaseUser).catch((err) => {
          console.error('Failed ensuring profile records:', err);
          setAuthError('Could not load your account profile. Please try again.');
        });
      } else {
        setProfile(null);
        setLocalAvatarDataUrl(null);
        setIsDeveloper(false);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, [ensureAccountRecords]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    setIsSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError('Sign-in was interrupted. Please allow popups and try again.');
      }
    } finally {
      setIsSigningIn(false);
    }
  }, []);

  const signOut = useCallback(async () => {
    setAuthError(null);
    await firebaseSignOut(auth);
  }, []);

  const setLocalAvatar = useCallback(
    (dataUrl: string | null) => {
      setLocalAvatarDataUrl(dataUrl);
      if (!user) return;
      try {
        if (dataUrl) {
          localStorage.setItem(localAvatarKey(user.uid), dataUrl);
        } else {
          localStorage.removeItem(localAvatarKey(user.uid));
        }
      } catch {
        // ignore storage quota errors
      }
    },
    [user],
  );

  const saveProfile = useCallback(
    async (next: {
      displayName: string;
      bio: string;
      studioFocus: StudioFocus;
      photoUrl?: string;
    }) => {
      if (!user) return;
      const uid = user.uid;
      const displayName = sanitizeDisplayName(next.displayName);
      const bio = next.bio.trim().slice(0, 240);
      const studioFocus = next.studioFocus;
      const photoUrl =
        next.photoUrl !== undefined
          ? sanitizeHttpsUrl(next.photoUrl)
          : sanitizeHttpsUrl(profile?.photoUrl);
      const publicPath = `users/${uid}/public/profile`;
      const publicRef = doc(db, 'users', uid, 'public', 'profile');

      try {
        await updateDoc(publicRef, {
          displayName,
          bio,
          photoUrl,
          studioFocus,
          updatedAt: serverTimestamp(),
        });
        setProfile({ uid, displayName, bio, photoUrl, studioFocus });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, publicPath);
      }
    },
    [user, profile?.photoUrl],
  );

  const avatarSrc =
    localAvatarDataUrl ||
    sanitizeHttpsUrl(profile?.photoUrl) ||
    sanitizeHttpsUrl(user?.photoURL) ||
    null;

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        avatarSrc,
        isDeveloper,
        authReady,
        authError,
        isSigningIn,
        signInWithGoogle,
        signOut,
        saveProfile,
        setLocalAvatar,
        clearAuthError: () => setAuthError(null),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
