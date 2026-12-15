'use client';

import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  setDoc,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import {
  clearDeletedVocabIds,
  clearLocalUserData,
  db,
  getDeletedVocabIds,
  getUserPrefs,
  saveUserPrefs,
  type LocalSpeakingSession,
  type LocalVocabItem,
  type UserPreferences,
} from './db';
import {
  getLessonProgressMap,
  getShopState,
  mergeLessonProgressMaps,
  mergeShopStates,
  saveLessonProgressMap,
  saveShopState,
  type LessonProgressRecord,
  type ShopState,
} from './shop';

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

export function isFirebaseConfigured(): boolean {
  return Boolean(
    firebaseConfig.apiKey && firebaseConfig.authDomain && firebaseConfig.projectId
  );
}

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
let cachedDb: Firestore | null = null;

function getFirebaseClients(): { auth: Auth; firestore: Firestore } | null {
  if (typeof window === 'undefined' || !isFirebaseConfigured()) return null;
  if (!cachedApp) {
    cachedApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  }
  if (!cachedAuth) cachedAuth = getAuth(cachedApp);
  if (!cachedDb) cachedDb = getFirestore(cachedApp);
  return { auth: cachedAuth, firestore: cachedDb };
}

export function getCurrentUser(): User | null {
  return getFirebaseClients()?.auth.currentUser ?? null;
}

export function subscribeAuthState(cb: (user: User | null) => void): () => void {
  const clients = getFirebaseClients();
  if (!clients) {
    cb(null);
    return () => {};
  }
  return onAuthStateChanged(clients.auth, cb);
}

export async function signInWithGoogle(): Promise<User> {
  const clients = getFirebaseClients();
  if (!clients) {
    throw new Error('Firebase belum dikonfigurasi di environment.');
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(clients.auth, provider);
  return cred.user;
}

export async function signOutGoogle(): Promise<void> {
  const clients = getFirebaseClients();
  if (!clients) return;
  await signOut(clients.auth);
}

export async function pushPrefsToCloud(prefs: UserPreferences): Promise<void> {
  const clients = getFirebaseClients();
  const uid = clients?.auth.currentUser?.uid;
  if (!clients || !uid) return;
  await setDoc(doc(clients.firestore, 'users', uid), { prefs }, { merge: true });
}

export async function pushShopAndLessonsToCloud(): Promise<void> {
  const clients = getFirebaseClients();
  const uid = clients?.auth.currentUser?.uid;
  if (!clients || !uid) return;
  const [prefs, shopState, lessonProgress] = await Promise.all([
    getUserPrefs(),
    Promise.resolve(getShopState()),
    Promise.resolve(getLessonProgressMap()),
  ]);
  await setDoc(
    doc(clients.firestore, 'users', uid),
    { prefs, shopState, lessonProgress },
    { merge: true }
  );
}

export async function pushSessionToCloud(session: LocalSpeakingSession): Promise<void> {
  const clients = getFirebaseClients();
  const uid = clients?.auth.currentUser?.uid;
  if (!clients || !uid) return;
  await setDoc(doc(clients.firestore, 'users', uid, 'sessions', session.id), session);
}

export async function pushVocabToCloud(item: LocalVocabItem): Promise<void> {
  const clients = getFirebaseClients();
  const uid = clients?.auth.currentUser?.uid;
  if (!clients || !uid) return;
  await setDoc(doc(clients.firestore, 'users', uid, 'vocab', item.id), item);
}

export async function deleteVocabFromCloud(id: string): Promise<void> {
  const clients = getFirebaseClients();
  const uid = clients?.auth.currentUser?.uid;
  if (!clients || !uid) return;
  await deleteDoc(doc(clients.firestore, 'users', uid, 'vocab', id));
}

export async function fetchCloudPrefs(uid: string): Promise<UserPreferences | null> {
  const clients = getFirebaseClients();
  if (!clients) return null;
  const snap = await getDoc(doc(clients.firestore, 'users', uid));
  const prefs = snap.data()?.prefs as UserPreferences | undefined;
  return prefs ?? null;
}

export async function syncAllWithCloud(
  uid: string,
  options?: { preferLocalPrefs?: boolean }
): Promise<{ uploaded: number; downloaded: number }> {
  const clients = getFirebaseClients();
  if (!clients) return { uploaded: 0, downloaded: 0 };
  const { firestore } = clients;

  const deletedVocabIds = new Set(getDeletedVocabIds());

  const [localPrefs, localSessions, localVocab, userSnap, sessionsSnap, vocabSnap] =
    await Promise.all([
      getUserPrefs(),
      db.speaking_sessions.toArray(),
      db.vocab_items.toArray(),
      getDoc(doc(firestore, 'users', uid)),
      getDocs(collection(firestore, 'users', uid, 'sessions')),
      getDocs(collection(firestore, 'users', uid, 'vocab')),
    ]);

  let uploaded = 0;
  let downloaded = 0;

  // 1. Sync user_prefs + shopState + lessonProgress on users/{uid}
  const userDocData = userSnap.data() as
    | {
        prefs?: UserPreferences;
        shopState?: Partial<ShopState>;
        lessonProgress?: Record<string, LessonProgressRecord>;
      }
    | undefined;
  const remotePrefs = userDocData?.prefs;
  let resolvedPrefs = localPrefs;
  if (options?.preferLocalPrefs && localPrefs.onboarded) {
    resolvedPrefs = localPrefs;
  } else if (remotePrefs && (!localPrefs.onboarded || remotePrefs.updatedAt > localPrefs.updatedAt)) {
    resolvedPrefs = remotePrefs;
    await saveUserPrefs(remotePrefs);
  }

  const mergedShop = mergeShopStates(getShopState(), userDocData?.shopState);
  const mergedLessons = mergeLessonProgressMaps(
    getLessonProgressMap(),
    userDocData?.lessonProgress
  );
  saveShopState(mergedShop, { silent: true });
  saveLessonProgressMap(mergedLessons, { silent: true });

  if (resolvedPrefs.onboarded) {
    await setDoc(
      doc(firestore, 'users', uid),
      {
        prefs: resolvedPrefs,
        shopState: mergedShop,
        lessonProgress: mergedLessons,
      },
      { merge: true }
    );
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('ngocehin:shop-updated'));
  }

  // 2. Sync speaking_sessions by id
  const remoteSessionMap = new Map<string, LocalSpeakingSession>();
  sessionsSnap.forEach((d) => {
    const s = d.data() as LocalSpeakingSession;
    if (s?.id) remoteSessionMap.set(s.id, s);
  });
  const localSessionMap = new Map(localSessions.map((s) => [s.id, s]));

  const sessionsToDownload: LocalSpeakingSession[] = [];
  const sessionsToUpload: LocalSpeakingSession[] = [];

  for (const [id, remote] of remoteSessionMap) {
    const local = localSessionMap.get(id);
    if (!local || (remote.eval_status === 'completed' && local.eval_status !== 'completed')) {
      sessionsToDownload.push(remote);
    }
  }
  for (const [id, local] of localSessionMap) {
    const remote = remoteSessionMap.get(id);
    if (!remote || (local.eval_status === 'completed' && remote.eval_status !== 'completed')) {
      sessionsToUpload.push(local);
    }
  }

  // 3. Sync vocab_items by lowercase word (respecting offline deletions)
  const remoteVocabByWord = new Map<string, LocalVocabItem>();
  const vocabIdsToDeleteRemote: string[] = [];
  vocabSnap.forEach((d) => {
    const v = d.data() as LocalVocabItem;
    if (!v?.id || !v?.word) return;
    if (deletedVocabIds.has(v.id)) {
      vocabIdsToDeleteRemote.push(v.id);
      return;
    }
    remoteVocabByWord.set(v.word.toLowerCase(), v);
  });
  const localVocabByWord = new Map(localVocab.map((v) => [v.word.toLowerCase(), v]));

  const vocabToDownload: LocalVocabItem[] = [];
  const vocabToUpload: LocalVocabItem[] = [];

  for (const [word, remote] of remoteVocabByWord) {
    if (!localVocabByWord.has(word)) vocabToDownload.push(remote);
  }
  for (const [word, local] of localVocabByWord) {
    if (!remoteVocabByWord.has(word)) vocabToUpload.push(local);
  }

  if (sessionsToDownload.length > 0 || vocabToDownload.length > 0) {
    await db.transaction('rw', db.speaking_sessions, db.vocab_items, async () => {
      if (sessionsToDownload.length > 0) {
        await db.speaking_sessions.bulkPut(sessionsToDownload);
      }
      if (vocabToDownload.length > 0) {
        await db.vocab_items.bulkPut(vocabToDownload);
      }
    });
    downloaded = sessionsToDownload.length + vocabToDownload.length;
  }

  // Batch upload & offline-delete to Firestore (max 400 ops per batch)
  const ops: Array<{ type: 'set' | 'delete'; ref: ReturnType<typeof doc>; data?: unknown }> = [
    ...sessionsToUpload.map((s) => ({
      type: 'set' as const,
      ref: doc(firestore, 'users', uid, 'sessions', s.id),
      data: s,
    })),
    ...vocabToUpload.map((v) => ({
      type: 'set' as const,
      ref: doc(firestore, 'users', uid, 'vocab', v.id),
      data: v,
    })),
    ...vocabIdsToDeleteRemote.map((id) => ({
      type: 'delete' as const,
      ref: doc(firestore, 'users', uid, 'vocab', id),
    })),
  ];

  for (let i = 0; i < ops.length; i += 400) {
    const batch = writeBatch(firestore);
    for (const op of ops.slice(i, i + 400)) {
      if (op.type === 'delete') batch.delete(op.ref);
      else batch.set(op.ref, op.data);
    }
    await batch.commit();
  }
  uploaded = sessionsToUpload.length + vocabToUpload.length;
  clearDeletedVocabIds();

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem('sp_last_sync_at', new Date().toISOString());
    } catch {
      // ignore
    }
  }

  return { uploaded, downloaded };
}

export async function deleteAccountData(uid: string): Promise<void> {
  const clients = getFirebaseClients();
  if (clients) {
    const { firestore } = clients;
    const [sessionsSnap, vocabSnap] = await Promise.all([
      getDocs(collection(firestore, 'users', uid, 'sessions')),
      getDocs(collection(firestore, 'users', uid, 'vocab')),
    ]);

    const refs = [
      ...sessionsSnap.docs.map((d) => d.ref),
      ...vocabSnap.docs.map((d) => d.ref),
      doc(firestore, 'users', uid),
    ];

    for (let i = 0; i < refs.length; i += 400) {
      const batch = writeBatch(firestore);
      for (const ref of refs.slice(i, i + 400)) {
        batch.delete(ref);
      }
      await batch.commit();
    }
  }

  await clearLocalUserData();
  await signOutGoogle();
}
