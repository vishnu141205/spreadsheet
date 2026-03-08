'use client';

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
} from 'react';
import {
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  GoogleAuthProvider,
  User as FirebaseUser,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInAnonymously,
} from 'firebase/auth';
import { doc, setDoc, getDoc } from 'firebase/firestore';
import { auth, db, firebaseError } from '@/config/firebase';
import { User } from '@/types';

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  configError: string | null;
  signInWithGoogle: () => Promise<void>;
  signInAsGuest: (displayName?: string) => Promise<void>;
  signUpWithEmail: (email: string, password: string, displayName: string) => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signOutUser: () => Promise<void>;
  setDisplayName: (name: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const COLORS = [
  '#FF6B6B', // Red
  '#4ECDC4', // Teal
  '#45B7D1', // Blue
  '#FFA07A', // Light Salmon
  '#98D8C8', // Mint
  '#F7DC6F', // Yellow
  '#BB8FCE', // Purple
  '#85C1E2', // Sky Blue
];

const getRandomColor = () => COLORS[Math.floor(Math.random() * COLORS.length)];

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const requireFirebase = useCallback(() => {
    if (!auth || !db) {
      throw new Error(firebaseError || 'Firebase is not configured for this environment');
    }
    return { auth, db };
  }, []);

  // Listen for auth state changes
  useEffect(() => {
    if (!auth || !db) {
      setIsLoading(false);
      return;
    }

    const authInstance = auth;
    const dbInstance = db;

    const unsubscribe = onAuthStateChanged(authInstance, async (firebaseUser) => {
      if (firebaseUser) {
        // Fetch or create user document
        const userDocRef = doc(dbInstance, 'users', firebaseUser.uid);
        const userDocSnap = await getDoc(userDocRef);

        let userData: User;
        if (userDocSnap.exists()) {
          userData = userDocSnap.data() as User;
        } else {
          // Create new user document
          userData = {
            id: firebaseUser.uid,
            email: firebaseUser.email || '',
            displayName: firebaseUser.displayName || 'Anonymous',
            color: getRandomColor(),
          };
          await setDoc(userDocRef, userData);
        }
        setUser(userData);
      } else {
        setUser(null);
      }
      setIsLoading(false);
    });

    return unsubscribe;
  }, []);

  const signInWithGoogle = useCallback(async () => {
    const services = requireFirebase();
    const provider = new GoogleAuthProvider();
    const result = await signInWithPopup(services.auth, provider);
    const userRef = doc(services.db, 'users', result.user.uid);
    const userSnap = await getDoc(userRef);

    if (!userSnap.exists()) {
      const userData: User = {
        id: result.user.uid,
        email: result.user.email || '',
        displayName: result.user.displayName || 'Google User',
        color: getRandomColor(),
      };
      await setDoc(userRef, userData);
    }
  }, [requireFirebase]);

  const signInAsGuest = useCallback(async (displayName?: string) => {
    const services = requireFirebase();
    const result = await signInAnonymously(services.auth);
    const userRef = doc(services.db, 'users', result.user.uid);
    const userSnap = await getDoc(userRef);
    const desiredName =
      displayName?.trim() || `Guest ${Math.random().toString(36).substring(7).toUpperCase()}`;

    if (!userSnap.exists()) {
      const userData: User = {
        id: result.user.uid,
        email: '',
        displayName: desiredName,
        color: getRandomColor(),
      };
      await setDoc(userRef, userData);
      setUser(userData);
      return;
    }

    const existingUser = userSnap.data() as User;
    if (displayName?.trim() && existingUser.displayName !== desiredName) {
      const updatedUser: User = { ...existingUser, displayName: desiredName };
      await setDoc(userRef, updatedUser, { merge: true });
      setUser(updatedUser);
    }
  }, [requireFirebase]);

  const signUpWithEmail = useCallback(async (email: string, password: string, displayName: string) => {
    const services = requireFirebase();
    const result = await createUserWithEmailAndPassword(services.auth, email, password);
    const userRef = doc(services.db, 'users', result.user.uid);
    const userData: User = {
      id: result.user.uid,
      email,
      displayName,
      color: getRandomColor(),
    };
    await setDoc(userRef, userData);
  }, [requireFirebase]);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    const services = requireFirebase();
    await signInWithEmailAndPassword(services.auth, email, password);
  }, [requireFirebase]);

  const signOutUser = useCallback(async () => {
    const services = requireFirebase();
    await signOut(services.auth);
    setUser(null);
  }, [requireFirebase]);

  const setDisplayName = useCallback(async (name: string) => {
    if (!user) return;
    const services = requireFirebase();
    const userRef = doc(services.db, 'users', user.id);
    await setDoc(userRef, { ...user, displayName: name }, { merge: true });
    setUser({ ...user, displayName: name });
  }, [user, requireFirebase]);

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        configError: firebaseError,
        signInWithGoogle,
        signInAsGuest,
        signUpWithEmail,
        signInWithEmail,
        signOutUser,
        setDisplayName,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
