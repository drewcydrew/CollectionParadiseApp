/**
 * UserContext.tsx
 *
 * Provides Firebase-backed authentication state for the app.
 *
 * State: user (UserAccount | null), isLoading.
 *
 * On mount, subscribes to the shared Firebase Auth project so session restore
 * is independent of endpoint data-source selection.
 */

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  ReactNode,
} from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { UserAccount } from "../types/types";
import {
  deleteCurrentUser,
  GoogleAuthTokens,
  loginUser,
  loginWithGoogle,
  logoutUser,
  registerUser,
  sendPasswordResetEmail,
  syncCurrentUserToDirectory,
} from "../api/auth";
import { useSettings } from "./EndpointSettings";
import { AUTH_FIREBASE_CONFIG } from "../config/authConfig";
import { initializeFirebaseWithConfig } from "../api/firebase/firebaseConfig";
import { setAuthToken } from "../api/httpClient";
import { onAuthStateChanged } from "firebase/auth";

// ─── Context shape ───────────────────────────────────────────────────────────

interface UserContextType {
  /** Authenticated user, or null if not logged in / no account. */
  user: UserAccount | null;
  /** True while a user-initiated auth operation is in progress. */
  isLoading: boolean;
  /** True once the initial Firebase auth restore has completed. */
  authInitialized: boolean;
  /** Error message from the most recent auth operation, or null. */
  authError: string | null;
  /** Non-blocking warning from directory sync operations. */
  directorySyncWarning: string | null;
  /** Sign in with email + password. */
  login: (
    email: string,
    password: string,
    options?: { skipDirectorySync?: boolean },
  ) => Promise<void>;
  /** Sign in with Google. */
  loginWithGoogle: (
    tokens?: GoogleAuthTokens,
    options?: { skipDirectorySync?: boolean },
  ) => Promise<void>;
  /** Create a new account and automatically sign in. */
  register: (
    email: string,
    password: string,
    displayName: string,
    options?: { skipDirectorySync?: boolean },
  ) => Promise<void>;
  /** Sign out: clears locally stored user and resets state. */
  logout: () => Promise<void>;
  /** Permanently delete the authenticated Firebase account. */
  deleteAccount: (password?: string) => Promise<void>;
  /** Send a password reset email for the current tenant. */
  resetPassword: (email: string) => Promise<void>;
  /** Sync the currently authenticated Firebase user to the directory. */
  syncDirectoryUser: (serverlessUrlOverride?: string) => Promise<void>;
  /** Clear any displayed auth error. */
  clearAuthError: () => void;
  /** Clear any displayed directory sync warning. */
  clearDirectorySyncWarning: () => void;
}

// ─── Context ─────────────────────────────────────────────────────────────────

const UserContext = createContext<UserContextType | null>(null);

// ─── Provider ────────────────────────────────────────────────────────────────

interface UserProviderProps {
  children: ReactNode;
}

export const UserProvider: React.FC<UserProviderProps> = ({ children }) => {
  const [user, setUser] = useState<UserAccount | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [authInitialized, setAuthInitialized] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [directorySyncWarning, setDirectorySyncWarning] = useState<
    string | null
  >(null);

  const { serverlessUrl } = useSettings();

  const getDirectorySyncKey = useCallback(
    (uid: string) => `directory_sync:${AUTH_FIREBASE_CONFIG.projectId}:${uid}`,
    [],
  );

  const maybeSyncDirectoryUser = useCallback(
    async (options?: { force?: boolean; serverlessUrlOverride?: string }) => {
      const { auth } = initializeFirebaseWithConfig(AUTH_FIREBASE_CONFIG);
      const currentUser = auth.currentUser;
      if (!currentUser) {
        return;
      }

      const syncKey = getDirectorySyncKey(currentUser.uid);
      const alreadySynced = (await AsyncStorage.getItem(syncKey)) === "1";
      if (!options?.force && alreadySynced) {
        return;
      }

      try {
        await syncCurrentUserToDirectory(
          AUTH_FIREBASE_CONFIG,
          options?.serverlessUrlOverride || serverlessUrl,
        );
        await AsyncStorage.setItem(syncKey, "1");
        setDirectorySyncWarning(null);
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : "Unable to sync this account to the share directory right now.";
        setDirectorySyncWarning(message);
        console.warn("[UserContext] Directory sync warning:", err);
      }
    },
    [getDirectorySyncKey, serverlessUrl],
  );

  // ── Startup: restore session from Firebase Auth persistence ───────────────
  useEffect(() => {
    let cancelled = false;
    const { auth } = initializeFirebaseWithConfig(AUTH_FIREBASE_CONFIG);

    setIsLoading(true);
    setAuthInitialized(false);

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (cancelled) {
        return;
      }

      if (firebaseUser) {
        const nextUser: UserAccount = {
          userId: firebaseUser.uid,
          username:
            firebaseUser.email || firebaseUser.providerData[0]?.email || "",
          displayName:
            firebaseUser.displayName ||
            firebaseUser.email ||
            firebaseUser.providerData[0]?.email ||
            "",
          createdAt:
            firebaseUser.metadata.creationTime || new Date().toISOString(),
        };

        setUser(nextUser);

        try {
          const token = await firebaseUser.getIdToken();
          setAuthToken(token);
        } catch (error) {
          console.warn("[UserContext] Failed to refresh auth token:", error);
          setAuthToken(null);
        }
      } else {
        setUser(null);
        setAuthToken(null);
      }

      setIsLoading(false);
      setAuthInitialized(true);
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  // ── login ────────────────────────────────────────────────────────────────
  const login = useCallback(
    async (
      email: string,
      password: string,
      options?: { skipDirectorySync?: boolean },
    ) => {
      setIsLoading(true);
      setAuthError(null);
      try {
        const newUser = await loginUser(AUTH_FIREBASE_CONFIG, email, password);
        setUser(newUser);
        if (!options?.skipDirectorySync) {
          await maybeSyncDirectoryUser();
        }
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : "Login failed. Please try again.";
        setAuthError(message);
        throw err;
      } finally {
        setIsLoading(false);
      }
    },
    [maybeSyncDirectoryUser],
  );

  const handleGoogleLogin = useCallback(
    async (
      tokens?: GoogleAuthTokens,
      options?: { skipDirectorySync?: boolean },
    ) => {
      setIsLoading(true);
      setAuthError(null);
      try {
        const newUser = await loginWithGoogle(AUTH_FIREBASE_CONFIG, tokens);
        setUser(newUser);
        if (!options?.skipDirectorySync) {
          await maybeSyncDirectoryUser({ force: true });
        }
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : "Google sign-in failed. Please try again.";
        setAuthError(message);
        throw err;
      } finally {
        setIsLoading(false);
      }
    },
    [maybeSyncDirectoryUser],
  );

  // ── register ─────────────────────────────────────────────────────────────
  const register = useCallback(
    async (
      email: string,
      password: string,
      displayName: string,
      options?: { skipDirectorySync?: boolean },
    ) => {
      setIsLoading(true);
      setAuthError(null);
      try {
        const newUser = await registerUser(
          AUTH_FIREBASE_CONFIG,
          email,
          password,
          displayName,
        );
        setUser(newUser);
        if (!options?.skipDirectorySync) {
          await maybeSyncDirectoryUser({ force: true });
        }
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : "Registration failed. Please try again.";
        setAuthError(message);
        throw err;
      } finally {
        setIsLoading(false);
      }
    },
    [maybeSyncDirectoryUser],
  );

  // ── logout ───────────────────────────────────────────────────────────────
  const logout = useCallback(async () => {
    setIsLoading(true);
    setAuthError(null);
    try {
      await logoutUser(AUTH_FIREBASE_CONFIG);
      setUser(null);
      setAuthToken(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const deleteAccount = useCallback(async (password?: string) => {
    setIsLoading(true);
    setAuthError(null);
    try {
      await deleteCurrentUser(AUTH_FIREBASE_CONFIG, password);
      setUser(null);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to delete this account right now.";
      setAuthError(message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const resetPassword = useCallback(async (email: string) => {
    setIsLoading(true);
    setAuthError(null);
    try {
      await sendPasswordResetEmail(AUTH_FIREBASE_CONFIG, email);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to send password reset email.";
      setAuthError(message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const syncDirectoryUser = useCallback(
    async (serverlessUrlOverride?: string) => {
      await maybeSyncDirectoryUser({
        force: true,
        serverlessUrlOverride,
      });
    },
    [maybeSyncDirectoryUser],
  );

  const clearAuthError = useCallback(() => setAuthError(null), []);
  const clearDirectorySyncWarning = useCallback(
    () => setDirectorySyncWarning(null),
    [],
  );

  const value = useMemo<UserContextType>(
    () => ({
      user,
      isLoading,
      authInitialized,
      authError,
      directorySyncWarning,
      login,
      loginWithGoogle: handleGoogleLogin,
      register,
      logout,
      deleteAccount,
      resetPassword,
      syncDirectoryUser,
      clearAuthError,
      clearDirectorySyncWarning,
    }),
    [
      user,
      isLoading,
      authInitialized,
      authError,
      directorySyncWarning,
      login,
      handleGoogleLogin,
      register,
      logout,
      deleteAccount,
      resetPassword,
      syncDirectoryUser,
      clearAuthError,
      clearDirectorySyncWarning,
    ],
  );

  return <UserContext.Provider value={value}>{children}</UserContext.Provider>;
};

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useUser(): UserContextType {
  const ctx = useContext(UserContext);
  if (!ctx) {
    throw new Error("useUser must be used inside a <UserProvider>");
  }
  return ctx;
}
