import { initializeApp, getApps, getApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type User,
} from "firebase/auth";
import firebaseConfig from "../../firebase-applet-config.json";
import type { AuthUserInfo } from "../types/doomskimmer";

export const GOOGLE_DOCS_SCOPES = [
  "https://www.googleapis.com/auth/documents.readonly",
  "https://www.googleapis.com/auth/drive.metadata.readonly",
] as const;

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
for (const scope of GOOGLE_DOCS_SCOPES) {
  provider.addScope(scope);
}
provider.setCustomParameters({
  prompt: "select_account",
  include_granted_scopes: "true",
});

// Access token is strictly stored in memory only (never localStorage or sessionStorage).
let cachedAccessToken: string | null = null;
let isSigningIn = false;

export function toAuthUserInfo(user: User): AuthUserInfo {
  return {
    uid: user.uid,
    displayName: user.displayName,
    email: user.email,
    photoURL: user.photoURL,
  };
}

export function initAuth(
  onAuthenticated: (user: AuthUserInfo, accessToken: string) => void,
  onNeedsAuth: (user: AuthUserInfo | null) => void
) {
  return onAuthStateChanged(auth, (user) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthenticated(toAuthUserInfo(user), cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onNeedsAuth(toAuthUserInfo(user));
      }
    } else {
      cachedAccessToken = null;
      onNeedsAuth(null);
    }
  });
}

export async function googleSignIn(): Promise<{
  user: AuthUserInfo;
  accessToken: string;
}> {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error(
        "Google sign-in succeeded, but no Workspace access token was granted. Please approve Google Docs access."
      );
    }
    cachedAccessToken = credential.accessToken;
    return {
      user: toAuthUserInfo(result.user),
      accessToken: cachedAccessToken,
    };
  } finally {
    isSigningIn = false;
  }
}

export function getCachedAccessToken(): string | null {
  return cachedAccessToken;
}

export function invalidateCachedAccessToken(): void {
  cachedAccessToken = null;
}

export async function googleSignOut(): Promise<void> {
  cachedAccessToken = null;
  await auth.signOut();
}
