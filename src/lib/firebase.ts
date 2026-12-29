import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  OAuthProvider,
  TwitterAuthProvider,
  signInWithPopup,
  signOut,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  verifyPasswordResetCode,
  confirmPasswordReset,
  sendEmailVerification,
  updateProfile,
  updatePassword,
  reauthenticateWithCredential,
  EmailAuthProvider,
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();
// Always show account chooser so shared devices never silently reuse a prior Google session
googleAuthProvider.setCustomParameters({ prompt: 'select_account' });

export const appleAuthProvider = new OAuthProvider('apple.com');
appleAuthProvider.addScope('email');
appleAuthProvider.addScope('name');

export const twitterAuthProvider = new TwitterAuthProvider();

import { validateStrongPassword, sanitizeNextPath, evaluatePasswordStrength } from '../utils/authValidation';
export { validateStrongPassword, sanitizeNextPath, evaluatePasswordStrength };

export async function applyAuthPersistence(rememberMe: boolean): Promise<void> {
  try {
    await setPersistence(auth, rememberMe ? browserLocalPersistence : browserSessionPersistence);
  } catch {
    // Restricted iframe/browser storage modes may fall back to Firebase default persistence
  }
}

export async function signInWithGoogle(rememberMe = false) {
  await applyAuthPersistence(rememberMe);
  return signInWithPopup(auth, googleAuthProvider);
}

export async function signInWithApple(rememberMe = false) {
  await applyAuthPersistence(rememberMe);
  return signInWithPopup(auth, appleAuthProvider);
}

export async function signInWithTwitter(rememberMe = false) {
  await applyAuthPersistence(rememberMe);
  return signInWithPopup(auth, twitterAuthProvider);
}

export async function signUpWithEmail(name: string, email: string, password: string, rememberMe = false) {
  const pwErr = validateStrongPassword(password);
  if (pwErr) {
    throw new Error(pwErr);
  }
  await applyAuthPersistence(rememberMe);
  const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
  if (name.trim()) {
    await updateProfile(credential.user, { displayName: name.trim() });
    await credential.user.getIdToken(true);
  }
  // Send Firebase's cryptographically signed, time-limited, single-use verification email
  try {
    await sendEmailVerification(credential.user, {
      url: `${window.location.origin}/verify-email`,
    });
  } catch {
    // Non-fatal; user can trigger resend from /verify-email
  }
  return credential;
}

export async function signInWithEmail(email: string, password: string, rememberMe = false) {
  await applyAuthPersistence(rememberMe);
  return signInWithEmailAndPassword(auth, email.trim(), password);
}

export async function resendEmailVerification() {
  const current = auth.currentUser;
  if (!current) {
    throw new Error('Please sign in first to resend a verification email.');
  }
  await sendEmailVerification(current, {
    url: `${window.location.origin}/verify-email`,
  });
}

export async function refreshEmailVerificationStatus(): Promise<boolean> {
  const current = auth.currentUser;
  if (!current) return false;
  await current.reload();
  await current.getIdToken(true);
  return Boolean(current.emailVerified);
}

export async function changeCurrentUserPassword(currentPassword: string, newPassword: string) {
  const current = auth.currentUser;
  if (!current || !current.email) {
    throw new Error('Please sign in again before changing your password.');
  }
  const hasPasswordProvider = current.providerData.some((p) => p.providerId === 'password');
  if (!hasPasswordProvider) {
    throw new Error('Your account uses Google Sign-In. Manage your password directly in your Google Account.');
  }
  const pwErr = validateStrongPassword(newPassword);
  if (pwErr) {
    throw new Error(pwErr);
  }
  const cred = EmailAuthProvider.credential(current.email, currentPassword);
  await reauthenticateWithCredential(current, cred);
  await updatePassword(current, newPassword);
}

export const resetPasswordWithEmail = (email: string) =>
  sendPasswordResetEmail(auth, email.trim(), {
    url: `${window.location.origin}/reset-password`,
  });

export async function verifyPasswordResetCodeToken(oobCode: string): Promise<string> {
  if (!oobCode || !oobCode.trim()) {
    throw new Error('This password reset link is missing its verification code.');
  }
  return verifyPasswordResetCode(auth, oobCode.trim());
}

export async function confirmPasswordResetWithCode(oobCode: string, newPassword: string): Promise<void> {
  if (!oobCode || !oobCode.trim()) {
    throw new Error('This password reset link is invalid or incomplete.');
  }
  const pwErr = validateStrongPassword(newPassword);
  if (pwErr) {
    throw new Error(pwErr);
  }
  await confirmPasswordReset(auth, oobCode.trim(), newPassword);
}

export const logOut = () => signOut(auth);

export function getAuthProviderIds(): string[] {
  const current = auth.currentUser;
  if (!current) return [];
  return current.providerData.map((p) => p.providerId);
}

export function mapFirebaseAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code ?? '';
  switch (code) {
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Incorrect email or password. Please check your details and try again.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in instead.';
    case 'auth/weak-password':
      return 'Please choose a stronger password (at least 12 characters recommended).';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a few minutes before trying again.';
    case 'auth/user-disabled':
      return 'This account has been disabled. Please contact support.';
    case 'auth/requires-recent-login':
      return 'For your security, please sign in again before completing this action.';
    case 'auth/unauthorized-domain':
      return 'This domain is not yet authorized in Firebase Authentication Console. Add this hostname under Authentication → Settings → Authorized domains.';
    case 'auth/operation-not-allowed':
      return 'This sign-in provider is not yet enabled in Firebase Authentication Console. Enable it under Authentication → Sign-in method, or continue with Google/email.';
    case 'auth/account-exists-with-different-credential':
      return 'An account already exists with this email using a different sign-in provider. Please sign in with your original method.';
    case 'auth/popup-closed-by-user':
      return 'Sign-in popup was closed before completing.';
    case 'auth/popup-blocked':
      return 'Popup was blocked by your browser. Please allow popups for this site and try again.';
    case 'auth/network-request-failed':
      return 'Network error while contacting the authentication service. Please check your connection.';
    case 'auth/expired-action-code':
      return 'This password reset link has expired. Please request a new reset email.';
    case 'auth/invalid-action-code':
      return 'This password reset link is invalid or has already been used. Please request a new one.';
    default:
      return err instanceof Error ? err.message : 'Authentication could not be completed.';
  }
}

export async function getIdTokenOptional(): Promise<string | null> {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) return null;
  try {
    return await user.getIdToken();
  } catch {
    return null;
  }
}

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) {
    throw new Error('User must be signed in.');
  }
  const token = await user.getIdToken();
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { ...init, headers });
}
