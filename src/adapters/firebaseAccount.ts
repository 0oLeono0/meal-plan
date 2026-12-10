import { getApps, initializeApp } from '@firebase/app';
import {
  connectAuthEmulator, createUserWithEmailAndPassword, getAuth, GoogleAuthProvider,
  onAuthStateChanged, sendPasswordResetEmail, signInWithEmailAndPassword, signInWithPopup, signOut,
} from '@firebase/auth';
import type { AccountConfig } from './accountConfig';

export interface MealPlanAccount { uid: string; email: string | null }

function authErrorCode(error: unknown): string {
  return typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string' ? error.code : '';
}

export function connectAccount(config: AccountConfig) {
  const name = `mealplan-${config.mode}`;
  const previous = getApps().find(app => app.name === name);
  const app = previous ?? initializeApp(config.options, name);
  const auth = getAuth(app);
  if (!previous && config.mode === 'emulator') connectAuthEmulator(auth, 'http://127.0.0.1:9099');

  return {
    observe(listener: (account: MealPlanAccount | null) => void) {
      return onAuthStateChanged(auth, user => listener(user ? { uid: user.uid, email: user.email } : null));
    },
    isCurrent(uid: string) { return auth.currentUser?.uid === uid; },
    async signIn(email: string, password: string) {
      await signInWithEmailAndPassword(auth, email, password);
    },
    async register(email: string, password: string) {
      await createUserWithEmailAndPassword(auth, email, password);
    },
    async reset(email: string) {
      auth.languageCode = 'ru';
      try { await sendPasswordResetEmail(auth, email); }
      catch (error) {
        if (authErrorCode(error) !== 'auth/user-not-found') throw error;
      }
    },
    async google() {
      await signInWithPopup(auth, new GoogleAuthProvider());
    },
    async signOut() { await signOut(auth); },
  };
}
