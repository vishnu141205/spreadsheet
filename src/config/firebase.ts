import { FirebaseApp, getApp, getApps, initializeApp } from 'firebase/app';
import { Auth, getAuth } from 'firebase/auth';
import { getDatabase, Database } from 'firebase/database';
import { getFirestore, Firestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  databaseURL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL,
};

let initializationError: string | null = null;

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;
let rtdb: Database | null = null;

// Check for missing config at runtime in the browser
let missingConfigKeys: string[] = [];
if (typeof window !== 'undefined') {
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  const authDomain = process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN;
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const appId = process.env.NEXT_PUBLIC_FIREBASE_APP_ID;

  if (!apiKey || apiKey.trim().length === 0) missingConfigKeys.push('NEXT_PUBLIC_FIREBASE_API_KEY');
  if (!authDomain || authDomain.trim().length === 0) missingConfigKeys.push('NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN');
  if (!projectId || projectId.trim().length === 0) missingConfigKeys.push('NEXT_PUBLIC_FIREBASE_PROJECT_ID');
  if (!appId || appId.trim().length === 0) missingConfigKeys.push('NEXT_PUBLIC_FIREBASE_APP_ID');
}

if (typeof window !== 'undefined' && missingConfigKeys.length === 0) {
  try {
    app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
    auth = getAuth(app);
    db = getFirestore(app);
    rtdb = getDatabase(app);
    
    console.log('🔥 Firebase initialized:', {
      hasApp: !!app,
      hasAuth: !!auth,
      hasDb: !!db,
      hasRtdb: !!rtdb,
      databaseURL: firebaseConfig.databaseURL
    });
  } catch (error) {
    initializationError =
      error instanceof Error ? error.message : 'Unknown Firebase initialization error';
    console.error('❌ Firebase initialization error:', initializationError);
  }
}

export const firebaseError =
  missingConfigKeys.length > 0
    ? `Firebase is not configured. Missing env vars: ${missingConfigKeys.join(', ')}`
    : initializationError;

export const isFirebaseConfigured = firebaseError === null;

export { app, auth, db, rtdb };

export default app;
