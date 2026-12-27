import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import {
  getAuth,
  Auth,
  GoogleAuthProvider,
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut
} from 'firebase/auth';
import {
  getFirestore,
  Firestore,
  doc,
  getDocFromServer
} from 'firebase/firestore';
import firebaseConfig from '../../../../firebase-applet-config.json';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write'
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

export const firebaseApp: FirebaseApp =
  getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

export const firebaseDb: Firestore = getFirestore(
  firebaseApp,
  firebaseConfig.firestoreDatabaseId
);

export const firebaseAuth: Auth = getAuth(firebaseApp);

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: firebaseAuth.currentUser?.uid ?? null,
      email: firebaseAuth.currentUser?.email ?? null,
      emailVerified: firebaseAuth.currentUser?.emailVerified ?? null,
      isAnonymous: firebaseAuth.currentUser?.isAnonymous ?? null,
      tenantId: firebaseAuth.currentUser?.tenantId ?? null,
      providerInfo:
        firebaseAuth.currentUser?.providerData?.map(provider => ({
          providerId: provider.providerId,
          email: provider.email
        })) || []
    },
    operationType,
    path
  };
  const serialized = JSON.stringify(errInfo);
  console.error('Firestore Error: ', serialized);
  throw new Error(serialized);
}

let connectionTested = false;

export async function testFirestoreConnection(): Promise<void> {
  if (connectionTested) return;
  connectionTested = true;
  if (typeof window === 'undefined') return;
  try {
    await getDocFromServer(doc(firebaseDb, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testFirestoreConnection();

export function subscribeFirebaseAuthState(
  onUpdate: (state: { authReady: boolean; user: User | null }) => void
): () => void {
  return onAuthStateChanged(firebaseAuth, user => {
    onUpdate({ authReady: true, user });
  });
}

export async function signInWithFirebaseGoogle(): Promise<User> {
  const cred = await signInWithPopup(firebaseAuth, googleProvider);
  return cred.user;
}

export async function signOutFirebase(): Promise<void> {
  await signOut(firebaseAuth);
}

export function isQuotaExceededFirestoreError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  return /quota exceeded|resource-exhausted/i.test(msg);
}

export function formatFirebaseSyncError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  if (isQuotaExceededFirestoreError(err)) {
    return 'Daily cloud sync quota reached. Local changes remain safe on this device and quota resets at midnight Pacific.';
  }
  if (/auth\/popup-closed-by-user/i.test(raw)) {
    return 'Google sign-in popup was closed before finishing.';
  }
  if (/auth\/popup-blocked/i.test(raw)) {
    return 'Pop-up was blocked by your browser. Please allow pop-ups for this site and try again.';
  }
  if (/auth\/network-request-failed|offline/i.test(raw)) {
    return 'Network unavailable — offline mode remains active on this device.';
  }
  if (/missing or insufficient permissions|permission-denied/i.test(raw)) {
    return 'Cloud access denied — verify your Google account email is verified.';
  }
  return raw || 'Cloud sync operation could not be completed.';
}
