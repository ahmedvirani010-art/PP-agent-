import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

export const SCOPES = [
  'https://www.googleapis.com/auth/drive',
  'https://www.googleapis.com/auth/drive.activity',
  'https://www.googleapis.com/auth/drive.activity.readonly',
  'https://www.googleapis.com/auth/drive.appdata',
  'https://www.googleapis.com/auth/drive.apps.readonly',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.install',
  'https://www.googleapis.com/auth/drive.meet.readonly',
  'https://www.googleapis.com/auth/drive.metadata',
  'https://www.googleapis.com/auth/drive.metadata.readonly',
  'https://www.googleapis.com/auth/drive.photos.readonly',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/drive.scripts',
] as const;

const app = initializeApp(firebaseConfig);
const firestoreDatabaseId = (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId;
export const db = firestoreDatabaseId
  ? getFirestore(app, firestoreDatabaseId)
  : getFirestore(app);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
for (const scope of SCOPES) {
  googleProvider.addScope(scope);
}
googleProvider.setCustomParameters({ prompt: 'select_account' });

// In-memory OAuth access token cache only (never persisted to localStorage or sessionStorage)
let isSigningIn = false;
let cachedAccessToken: string | null = null;
let cachedDriveUser: User | null = null;
const authListeners = new Set<(state: { user: User | null; accessToken: string | null }) => void>();

function notifyDriveAuthListeners() {
  const snapshot = { user: cachedDriveUser, accessToken: cachedAccessToken };
  authListeners.forEach((fn) => fn(snapshot));
}

onAuthStateChanged(auth, (user) => {
  if (user && cachedAccessToken) {
    cachedDriveUser = user;
  } else if (!isSigningIn) {
    cachedAccessToken = null;
    cachedDriveUser = null;
  }
  notifyDriveAuthListeners();
});

export function subscribeGoogleDriveAuth(
  listener: (state: { user: User | null; accessToken: string | null }) => void
): () => void {
  authListeners.add(listener);
  listener({ user: cachedDriveUser, accessToken: cachedAccessToken });
  return () => {
    authListeners.delete(listener);
  };
}

export function getAccessToken(): string | null {
  return cachedAccessToken;
}

export function getDriveAuthSnapshot(): { user: User | null; accessToken: string | null } {
  return { user: cachedDriveUser, accessToken: cachedAccessToken };
}

export function clearDriveAccessToken(): void {
  cachedAccessToken = null;
  notifyDriveAuthListeners();
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration: client is offline.');
      return false;
    }
    return true;
  }
}

export async function googleSignIn(): Promise<{ user: User; accessToken: string }> {
  isSigningIn = true;
  try {
    const result = await signInWithPopup(auth, googleProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Could not obtain Google Drive access token. Please try signing in again.');
    }
    cachedAccessToken = credential.accessToken;
    cachedDriveUser = result.user;
    notifyDriveAuthListeners();
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export async function signInWithGoogle(): Promise<User> {
  const { user } = await googleSignIn();
  return user;
}

export async function signOutUser(): Promise<void> {
  cachedAccessToken = null;
  cachedDriveUser = null;
  await signOut(auth);
  notifyDriveAuthListeners();
}

export function getFirebaseProjectLinks() {
  return {
    projectId: firebaseConfig.projectId,
    databaseId: firestoreDatabaseId || '(default)',
  };
}
