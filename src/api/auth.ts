import { NotifyRecipientUser, UserAccount } from "../types/types";
import type { FirebaseConfig } from "../config/authConfig";
import { initializeFirebaseWithConfig } from "./firebase/firebaseConfig";
import { provisionUserViaUsersRoute } from "./users";
import {
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  GoogleAuthProvider,
  reauthenticateWithCredential,
  sendPasswordResetEmail as firebaseSendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithCredential,
  signInWithPopup,
  signOut,
  updateProfile,
  type User as FirebaseUser,
} from "firebase/auth";
import { doc, setDoc, serverTimestamp } from "@firebase/firestore";
import { getAuthHeaders } from "./httpClient";

type FirebaseErrorLike = {
  code?: string;
  message?: string;
};

function mapGoogleAuthError(error: unknown): Error {
  const firebaseError = error as FirebaseErrorLike | null;
  const code = String(firebaseError?.code || "").trim();

  switch (code) {
    case "auth/popup-blocked":
      return new Error(
        "Google sign-in popup was blocked by your browser. Please allow popups for this site and try again.",
      );
    case "auth/popup-closed-by-user":
      return new Error("Google sign-in was cancelled before completion.");
    case "auth/cancelled-popup-request":
      return new Error(
        "Another Google sign-in attempt was already in progress. Please try again.",
      );
    case "auth/operation-not-supported-in-this-environment":
      return new Error(
        "Google sign-in is not available in this browser environment.",
      );
    case "auth/unauthorized-domain":
      return new Error(
        "This website domain is not authorized for Google sign-in in Firebase.",
      );
    default: {
      const message = String(firebaseError?.message || "").trim();
      return new Error(message || "Google sign-in failed. Please try again.");
    }
  }
}

function mapDeleteAccountError(error: unknown): Error {
  const firebaseError = error as FirebaseErrorLike | null;
  const code = String(firebaseError?.code || "").trim();

  switch (code) {
    case "auth/wrong-password":
    case "auth/invalid-credential":
    case "auth/invalid-login-credentials":
      return new Error("Incorrect password. Please try again.");
    case "auth/requires-recent-login":
    case "auth/user-token-expired":
      return new Error(
        "Please sign in again and then try deleting your account.",
      );
    case "auth/too-many-requests":
      return new Error(
        "Too many attempts. Please wait a moment and try again.",
      );
    default: {
      const message = String(firebaseError?.message || "").trim();
      return new Error(
        message || "Unable to delete this account. Please try again.",
      );
    }
  }
}

function mapSignInError(error: unknown, fallbackMessage: string): Error {
  const firebaseError = error as FirebaseErrorLike | null;
  const code = String(firebaseError?.code || "").trim();

  switch (code) {
    case "auth/invalid-credential":
    case "auth/invalid-login-credentials":
    case "auth/wrong-password":
      return new Error("Incorrect password. Please try again.");
    case "auth/user-not-found":
      return new Error("We couldn't find an account for that email.");
    case "auth/email-already-in-use":
      return new Error("An account with that email already exists.");
    case "auth/weak-password":
      return new Error("Your password is too weak. Please choose a stronger one.");
    default: {
      const message = String(firebaseError?.message || "").trim();
      return new Error(message || fallbackMessage);
    }
  }
}

interface UserListEntryResponse {
  id: string;
  firebase_id?: string | null;
  email: string | null;
  display_name: string | null;
  display_label?: string | null;
}

export interface GoogleAuthTokens {
  idToken?: string | null;
  accessToken?: string | null;
}

function mapFirebaseUserData(userData: {
  uid: string;
  email: string | null;
  displayName: string | null;
  creationTime?: string | null;
}): UserAccount {
  const email = userData.email || "";
  const displayName = userData.displayName || email;
  return {
    userId: userData.uid,
    username: email,
    displayName,
    createdAt: userData.creationTime || new Date().toISOString(),
  };
}

function mapFirebaseUser(user: FirebaseUser): UserAccount {
  return mapFirebaseUserData({
    uid: user.uid,
    email: user.email || user.providerData[0]?.email || null,
    displayName: user.displayName,
    creationTime: user.metadata.creationTime,
  });
}

function mapRecipient(raw: UserListEntryResponse): NotifyRecipientUser {
  const firebaseUserId = String(raw.firebase_id || "").trim();
  const resolvedUserId = firebaseUserId || raw.id;
  const email = String(raw.email || "").trim();
  const displayName = String(raw.display_name || "").trim();
  const displayLabel = String(raw.display_label || "").trim();
  const fallbackContact = displayLabel || displayName || resolvedUserId;

  return {
    userId: resolvedUserId,
    // NotifyRecipientUser currently requires a non-empty email string.
    email: email || fallbackContact,
    displayName: displayLabel || displayName || email || resolvedUserId,
  };
}

async function upsertUserProfile(
  firebaseConfig: FirebaseConfig,
  user: FirebaseUser,
  displayNameOverride?: string,
): Promise<void> {
  const { db } = initializeFirebaseWithConfig(firebaseConfig);
  const displayName = displayNameOverride || user.displayName || user.email || "";
  const email = user.email || user.providerData[0]?.email || "";

  await setDoc(
    doc(db, "users", user.uid),
    {
      userId: user.uid,
      email,
      displayName,
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );
}

async function handleListResponse(
  res: Response,
): Promise<UserListEntryResponse[]> {
  if (!res.ok) {
    let message = `Error: ${res.status}`;
    try {
      const body = await res.json();
      if (body?.error) message = body.error;
      else if (body?.message) message = body.message;
    } catch {
      // Ignore JSON parse errors on error responses
    }
    throw new Error(message);
  }

  const data = await res.json();
  if (!Array.isArray(data)) {
    throw new Error("Invalid users response from server.");
  }

  return data as UserListEntryResponse[];
}

async function syncFirebaseUserToDirectory(
  serverlessUrl: string,
  user: FirebaseUser,
): Promise<void> {
  try {
    await provisionUserViaUsersRoute(serverlessUrl, {
      id: user.uid,
      firebase_id: user.uid,
      provider_uid: user.uid,
      email: user.email || user.providerData[0]?.email || undefined,
      display_name: user.displayName,
    });
  } catch (error) {
    if (error instanceof Error) {
      throw new Error(`Directory sync failed: ${error.message}`);
    }
    throw new Error("Directory sync failed.");
  }
}

/**
 * Register a new user account.
 */
export async function registerUser(
  firebaseConfig: FirebaseConfig,
  email: string,
  password: string,
  displayName: string,
): Promise<UserAccount> {
  const { auth, db } = initializeFirebaseWithConfig(firebaseConfig);
  const normalizedEmail = email.trim().toLowerCase();
  const normalizedDisplayName = displayName.trim();

  try {
    const credential = await createUserWithEmailAndPassword(
      auth,
      normalizedEmail,
      password,
    );

    await updateProfile(credential.user, {
      displayName: normalizedDisplayName,
    });

    await setDoc(
      doc(db, "users", credential.user.uid),
      {
        userId: credential.user.uid,
        email: normalizedEmail,
        displayName: normalizedDisplayName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );

    return mapFirebaseUserData({
      uid: credential.user.uid,
      email: credential.user.email,
      displayName: normalizedDisplayName,
      creationTime: credential.user.metadata.creationTime,
    });
  } catch (error) {
    throw mapSignInError(error, "Registration failed. Please try again.");
  }
}

/**
 * Sign in with existing credentials.
 */
export async function loginUser(
  firebaseConfig: FirebaseConfig,
  email: string,
  password: string,
): Promise<UserAccount> {
  const { auth } = initializeFirebaseWithConfig(firebaseConfig);

  try {
    const credential = await signInWithEmailAndPassword(
      auth,
      email.trim().toLowerCase(),
      password,
    );
    return mapFirebaseUser(credential.user);
  } catch (error) {
    throw mapSignInError(error, "Sign-in failed. Please try again.");
  }
}

/**
 * Sign in with Google using either a web popup or a Firebase credential.
 */
export async function loginWithGoogle(
  firebaseConfig: FirebaseConfig,
  tokens?: GoogleAuthTokens,
): Promise<UserAccount> {
  try {
    const { auth } = initializeFirebaseWithConfig(firebaseConfig);
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });

    const credential = tokens
      ? await signInWithCredential(
          auth,
          GoogleAuthProvider.credential(
            tokens.idToken ?? undefined,
            tokens.accessToken ?? undefined,
          ),
        )
      : await signInWithPopup(auth, provider);

    await upsertUserProfile(firebaseConfig, credential.user);
    return mapFirebaseUser(credential.user);
  } catch (error) {
    throw mapGoogleAuthError(error);
  }
}

/**
 * Syncs the current Firebase user to the SQL users directory endpoint.
 *
 * This is intentionally separate from auth success so callers can treat
 * directory sync failures as non-blocking soft errors.
 */
export async function syncCurrentUserToDirectory(
  firebaseConfig: FirebaseConfig,
  serverlessUrl: string,
): Promise<void> {
  const { auth } = initializeFirebaseWithConfig(firebaseConfig);
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error("No authenticated Firebase user is available to sync.");
  }

  await syncFirebaseUserToDirectory(serverlessUrl, currentUser);
}

/**
 * Permanently delete the currently authenticated Firebase user account.
 *
 * Firebase requires a recent sign-in before deleteUser() can run. For
 * email/password accounts we reauthenticate with the provided password.
 * Google-authenticated accounts are not automatically reauthenticated here; the
 * caller should prompt the user to re-sign or show a clear message.
 */
export async function deleteCurrentUser(
  firebaseConfig: FirebaseConfig,
  password?: string,
): Promise<void> {
  const { auth } = initializeFirebaseWithConfig(firebaseConfig);
  const currentUser = auth.currentUser;

  if (!currentUser) {
    throw new Error("No authenticated Firebase user is available to delete.");
  }

  try {
    const passwordProvider = currentUser.providerData.some(
      (provider) => provider.providerId === "password",
    );

    if (passwordProvider) {
      const email = currentUser.email?.trim();
      if (!email) {
        throw new Error(
          "This account does not have an email address attached to it.",
        );
      }
      if (!password || !password.trim()) {
        throw new Error("Please enter your password to confirm account deletion.");
      }

      const credential = EmailAuthProvider.credential(email, password.trim());
      await reauthenticateWithCredential(currentUser, credential);
    } else if (
      currentUser.providerData.some(
        (provider) => provider.providerId === "google.com",
      )
    ) {
      throw new Error(
        "Please sign out and back in with Google, then try deleting this account again.",
      );
    }

    await deleteUser(currentUser);
  } catch (error) {
    if (error instanceof Error) {
      throw mapDeleteAccountError(error);
    }
    throw new Error("Unable to delete this account. Please try again.");
  }
}

/**
 * Sign out from Firebase Auth.
 */
export async function logoutUser(
  firebaseConfig: FirebaseConfig,
): Promise<void> {
  const { auth } = initializeFirebaseWithConfig(firebaseConfig);
  await signOut(auth);
}

/**
 * Send a password reset email for the current Firebase tenant.
 */
export async function sendPasswordResetEmail(
  firebaseConfig: FirebaseConfig,
  email: string,
): Promise<void> {
  const { auth } = initializeFirebaseWithConfig(firebaseConfig);
  await firebaseSendPasswordResetEmail(auth, email.trim().toLowerCase());
}

/**
 * Fetch users for recipient selectors.
 *
 * Backend: GET /users
 */
export async function fetchUsers(
  serverlessUrl: string,
): Promise<NotifyRecipientUser[]> {
  const res = await fetch(`${serverlessUrl}/users`, {
    method: "GET",
    headers: {
      "Content-Type": "application/json",
      ...getAuthHeaders(),
    },
  });

  const users = await handleListResponse(res);
  return users.map(mapRecipient).filter((user) => !!user.userId);
}
