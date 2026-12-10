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
import { Platform } from "react-native";
import { onAuthStateChanged } from "firebase/auth";
import { collection, doc, getDoc, getDocs, setDoc } from "firebase/firestore";
import {
  AUTH_FIREBASE_CONFIG,
  type FirebaseConfig,
} from "../config/authConfig";
import { initializeFirebaseWithConfig } from "../api/firebase/firebaseConfig";
import { syncCurrentUserToDirectory } from "../api/auth";

// Combined configuration type
export interface EndpointConfig {
  label: string;
  apiUrl: string;
  borrowUrl?: string;
  description: string;
  dataPortalUrl: string;
  firebaseConfig: FirebaseConfig;
  requiresPassword?: boolean;
  password?: string;
}

export interface EndpointSelectionRequest {
  reason?: string;
  target?:
    | {
        screen: "Harvest";
        params?: {
          cropId?: string;
          gardenId?: string;
          clearFilters?: boolean;
        };
      }
    | { screen: "Cultivate" };
}

interface SettingsContextType {
  serverlessUrl: string;
  selectedConfig: EndpointConfig;
  firebaseConfig: FirebaseConfig;
  updateEndpointConfig: (
    configLabel: string,
    password?: string,
  ) => Promise<void>;
  enrollTenantWithAccessCode: (code: string) => Promise<{
    success: boolean;
    message: string;
  }>;
  validatePassword: (configLabel: string, password: string) => boolean;
  resetToDefault: () => Promise<void>;
  isLoading: boolean;
  availableConfigs: EndpointConfig[];
  registerEndpointChangeCallback: (
    callback: (
      newConfig: EndpointConfig,
      oldConfig: EndpointConfig,
    ) => Promise<void>,
  ) => () => void;
  requestEndpointSelection: (request?: EndpointSelectionRequest) => void;
  registerEndpointSelectionRequestCallback: (
    callback: (request: EndpointSelectionRequest) => void,
  ) => () => void;
  // Autosave setting
  autosaveEnabled: boolean;
  setAutosaveEnabled: (enabled: boolean) => Promise<void>;
  // null = still loading, true = stored selection exists, false = no selection stored
  hasStoredSelection: boolean | null;
  settingsLoadError: string | null;
  reloadSettings: () => Promise<void>;
  /** True while the tenant list is being (re)loaded. */
  isTenantListLoading: boolean;
  /** Auth uid the current tenant list was loaded for (undefined = never loaded). */
  tenantsLoadedForUid: string | null | undefined;
}

const TENANT_LOAD_TIMEOUT_MS = 15000;
const TENANT_LOAD_RETRY_DELAY_MS = 1500;
const DIRECTORY_SYNC_TIMEOUT_MS = 15000;
const DIRECTORY_SYNC_RETRY_DELAYS_MS = [0, 2000, 5000, 10000];

const delay = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  message: string,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timeoutId = setTimeout(() => reject(new Error(message)), ms);
    promise.then(
      (value) => {
        clearTimeout(timeoutId);
        resolve(value);
      },
      (error) => {
        clearTimeout(timeoutId);
        reject(error);
      },
    );
  });
}

const EMPTY_ENDPOINT_CONFIG: EndpointConfig = {
  label: "Loading tenant...",
  apiUrl: "",
  borrowUrl: undefined,
  description: "Loading tenant list...",
  dataPortalUrl: "",
  firebaseConfig: AUTH_FIREBASE_CONFIG,
  requiresPassword: false,
};

const LOCAL_DEV_URL = (process.env.EXPO_PUBLIC_LOCAL_API_URL || "")
  .trim()
  .replace(/\/+$/, "");

/** Only defined in development builds, and only when a local URL is configured. */
const LOCAL_DEV_CONFIG: EndpointConfig | null =
  __DEV__ && LOCAL_DEV_URL
    ? {
        label: "Local dev",
        apiUrl: `${LOCAL_DEV_URL}/api`,
        description: `Local dataportal at ${LOCAL_DEV_URL}`,
        dataPortalUrl: LOCAL_DEV_URL,
        firebaseConfig: AUTH_FIREBASE_CONFIG,
        requiresPassword: false,
      }
    : null;

const getConfigValue = (
  record: Record<string, unknown>,
  keys: string[],
): string | undefined => {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "string" && value.trim()) {
      return value.trim();
    }
    if (typeof value !== "undefined" && value !== null) {
      const text = String(value).trim();
      if (text) {
        return text;
      }
    }
  }

  return undefined;
};

const mapTenantDocumentToEndpointConfig = (
  raw: Record<string, unknown>,
): EndpointConfig | null => {
  const label = getConfigValue(raw, ["name", "tenantName", "label"]);
  const apiUrl = getConfigValue(raw, ["apiUrl", "apipUrl", "apiURL"]);
  const borrowUrl = getConfigValue(raw, ["borrowUrl"]);
  const dataPortalUrl = getConfigValue(raw, [
    "endpointUrl",
    "endpointUrL",
    "endpointURL",
    "dataPortalUrl",
  ]);

  if (!label || !apiUrl || !dataPortalUrl) {
    return null;
  }

  return {
    label,
    apiUrl,
    borrowUrl,
    description: `${label} tenancy`,
    dataPortalUrl,
    firebaseConfig: AUTH_FIREBASE_CONFIG,
    requiresPassword: false,
  };
};

const normalizeTenantVisibilityKey = (value: unknown): string | null => {
  if (typeof value === "string") {
    const normalized = value.trim();
    return normalized || null;
  }

  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }

  return null;
};

const getVisibleTenantKeys = async (
  db: ReturnType<typeof initializeFirebaseWithConfig>["db"],
  uid?: string | null,
): Promise<Set<string>> => {
  const visibleKeys = new Set<string>();

  if (!uid) {
    return visibleKeys;
  }

  const whitelistSnapshot = await getDocs(
    collection(db, "users", uid, "tenants"),
  );

  for (const doc of whitelistSnapshot.docs) {
    const record = doc.data() as Record<string, unknown>;
    const candidateFields = [
      doc.id,
      record.tenantId,
      record.id,
      record.name,
      record.label,
      record.tenantName,
      record.tenantLabel,
    ];

    for (const candidate of candidateFields) {
      const normalized = normalizeTenantVisibilityKey(candidate);
      if (normalized) {
        visibleKeys.add(normalized.toLowerCase());
      }
    }
  }

  return visibleKeys;
};

export const SETTINGS_KEY = "user_settings";

/**
 * Build an iOS Google OAuth redirect URI from an iOS client ID.
 *
 * Example client ID:
 * 1234567890-abcdefg.apps.googleusercontent.com
 *
 * Redirect URI:
 * com.googleusercontent.apps.1234567890-abcdefg:/oauthredirect
 */
export function buildIosGoogleRedirectUri(
  iosClientId?: string,
): string | undefined {
  const normalized = String(iosClientId || "").trim();
  if (!normalized) {
    return undefined;
  }

  const suffix = ".apps.googleusercontent.com";
  if (!normalized.endsWith(suffix)) {
    return undefined;
  }

  const clientPrefix = normalized.slice(0, -suffix.length).trim();
  if (!clientPrefix) {
    return undefined;
  }

  return `com.googleusercontent.apps.${clientPrefix}:/oauthredirect`;
}

/**
 * Synchronously reads the stored endpoint config from localStorage on web.
 * Avoids the async gap between SettingsProvider mount and loadSettings() resolve,
 * which would otherwise cause screens to fire API calls with the wrong default URL.
 * Returns null on native (async loading handles that path).
 */
function getWebSyncInitial(): {
  config: EndpointConfig;
  hasStoredSelection: boolean;
} | null {
  if (Platform.OS !== "web") return null;
  try {
    const saved =
      typeof localStorage !== "undefined"
        ? localStorage.getItem(SETTINGS_KEY)
        : null;
    if (saved) {
      const settings = JSON.parse(saved);
      const hasStoredSelection = Boolean(settings.selectedConfigLabel);
      return {
        config: EMPTY_ENDPOINT_CONFIG,
        hasStoredSelection,
      };
    }
    return { config: EMPTY_ENDPOINT_CONFIG, hasStoredSelection: false };
  } catch {
    return null;
  }
}

export async function getStoredEndpointSelectionLabel(): Promise<
  string | null
> {
  try {
    const savedSettings = await AsyncStorage.getItem(SETTINGS_KEY);
    if (!savedSettings) return null;

    const settings = JSON.parse(savedSettings);
    return typeof settings.selectedConfigLabel === "string"
      ? settings.selectedConfigLabel
      : null;
  } catch (error) {
    console.error("Error loading stored endpoint selection:", error);
    return null;
  }
}

const SettingsContext = createContext<SettingsContextType | undefined>(
  undefined,
);

export const SettingsProvider: React.FC<{ children: ReactNode }> = ({
  children,
}) => {
  const [webInit] = useState(getWebSyncInitial);
  const [availableConfigs, setAvailableConfigs] = useState<EndpointConfig[]>(
    [],
  );
  const [selectedConfig, setSelectedConfig] = useState<EndpointConfig>(
    webInit?.config ?? EMPTY_ENDPOINT_CONFIG,
  );
  const [hasStoredSelection, setHasStoredSelection] = useState<boolean | null>(
    webInit?.hasStoredSelection ?? null,
  );
  const [isLoading, setIsLoading] = useState(true);
  const [isTenantListLoading, setIsTenantListLoading] = useState(true);
  const [tenantsLoadedForUid, setTenantsLoadedForUid] = useState<
    string | null | undefined
  >(undefined);
  const [settingsLoadError, setSettingsLoadError] = useState<string | null>(
    null,
  );
  const [autosaveEnabled, setAutosaveEnabledState] = useState(true);
  const settingsLoadGeneration = React.useRef(0);
  const provisioningGeneration = React.useRef(0);
  const endpointChangeCallbacks = React.useRef(
    new Set<
      (newConfig: EndpointConfig, oldConfig: EndpointConfig) => Promise<void>
    >(),
  );
  const endpointSelectionRequestCallbacks = React.useRef(
    new Set<(request: EndpointSelectionRequest) => void>(),
  );

  const loadTenantConfigs = useCallback(async (
    uid: string | null,
  ): Promise<EndpointConfig[]> => {
    // Signed-out users have an empty whitelist, so no tenant can be visible.
    if (!uid) {
      return [];
    }

    const { db } = initializeFirebaseWithConfig(AUTH_FIREBASE_CONFIG);
    const [visibleTenantKeys, snapshot] = await Promise.all([
      getVisibleTenantKeys(db, uid),
      getDocs(collection(db, "tenants")),
    ]);
    const tenantConfigs = snapshot.docs
      .map((tenantDoc) => {
        const data = tenantDoc.data() as Record<string, unknown>;
        const mapped = mapTenantDocumentToEndpointConfig(data);
        if (!mapped) {
          return null;
        }

        const matchCandidates = [
          tenantDoc.id,
          data.tenantId,
          data.id,
          data.name,
          data.label,
          data.tenantName,
          data.tenantLabel,
          mapped.label,
        ];

        const isVisible = matchCandidates.some((value) => {
          const normalized = normalizeTenantVisibilityKey(value);
          return normalized
            ? visibleTenantKeys.has(normalized.toLowerCase())
            : false;
        });

        return isVisible ? mapped : null;
      })
      .filter((config): config is EndpointConfig => Boolean(config));

    const sortedConfigs = tenantConfigs.sort((a, b) =>
      a.label.localeCompare(b.label, undefined, { sensitivity: "base" }),
    );

    // Dev only: offer the locally running dataportal as an extra tenant.
    // Set EXPO_PUBLIC_LOCAL_API_URL (e.g. http://localhost:3001) in .env.local.
    if (LOCAL_DEV_CONFIG) {
      sortedConfigs.push(LOCAL_DEV_CONFIG);
    }

    return sortedConfigs;
  }, []);

  const loadSettings = useCallback(async (uid: string | null): Promise<void> => {
    const generation = ++settingsLoadGeneration.current;
    const isCurrent = () => generation === settingsLoadGeneration.current;
    setIsTenantListLoading(true);

    const loadTenantConfigsWithRetry = async (): Promise<EndpointConfig[]> => {
      try {
        return await withTimeout(
          loadTenantConfigs(uid),
          TENANT_LOAD_TIMEOUT_MS,
          "Timed out loading library services.",
        );
      } catch (error) {
        if (!isCurrent()) throw error;
        console.warn("[EndpointSettings] Tenant load failed, retrying:", error);
        await delay(TENANT_LOAD_RETRY_DELAY_MS);
        if (!isCurrent()) throw error;
        return await withTimeout(
          loadTenantConfigs(uid),
          TENANT_LOAD_TIMEOUT_MS,
          "Timed out loading library services.",
        );
      }
    };

    try {
      const [tenantConfigs, savedSettings] = await Promise.all([
        loadTenantConfigsWithRetry(),
        AsyncStorage.getItem(SETTINGS_KEY),
      ]);
      if (!isCurrent()) return;

      setAvailableConfigs(tenantConfigs);
      setSettingsLoadError(null);
      const defaultConfig = tenantConfigs[0] ?? EMPTY_ENDPOINT_CONFIG;

      if (savedSettings) {
        const settings = JSON.parse(savedSettings);
        const savedLabel =
          typeof settings.selectedConfigLabel === "string"
            ? settings.selectedConfigLabel
            : null;
        const matchingConfig = savedLabel
          ? tenantConfigs.find((config) => config.label === savedLabel)
          : undefined;

        if (matchingConfig) {
          setSelectedConfig(matchingConfig);
          setHasStoredSelection(true);
        } else if (savedLabel) {
          setSelectedConfig(EMPTY_ENDPOINT_CONFIG);
          setHasStoredSelection(false);
        } else {
          setSelectedConfig(defaultConfig);
          setHasStoredSelection(false);
        }

        if (settings.autosaveEnabled !== undefined) {
          setAutosaveEnabledState(settings.autosaveEnabled);
        }
      } else if (defaultConfig !== EMPTY_ENDPOINT_CONFIG) {
        setSelectedConfig(defaultConfig);
        setHasStoredSelection(false);
      } else {
        setSelectedConfig(EMPTY_ENDPOINT_CONFIG);
        setHasStoredSelection(false);
      }
    } catch (error) {
      if (!isCurrent()) return;
      console.error("Error loading settings:", error);
      setAvailableConfigs([]);
      setSelectedConfig(EMPTY_ENDPOINT_CONFIG);
      setHasStoredSelection(false);
      setSettingsLoadError(
        "Unable to load library services. Check your connection and try again.",
      );
    } finally {
      if (isCurrent()) {
        setIsLoading(false);
        setIsTenantListLoading(false);
        setTenantsLoadedForUid(uid);
      }
    }
  }, [loadTenantConfigs]);

  const reloadSettings = useCallback(async (): Promise<void> => {
    const { auth } = initializeFirebaseWithConfig(AUTH_FIREBASE_CONFIG);
    await loadSettings(auth.currentUser?.uid ?? null);
  }, [loadSettings]);

  useEffect(() => {
    const { auth } = initializeFirebaseWithConfig(AUTH_FIREBASE_CONFIG);
    let isActive = true;
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (isActive) {
        void loadSettings(user?.uid ?? null);
      }
    });

    return () => {
      isActive = false;
      settingsLoadGeneration.current += 1;
      unsubscribe();
    };
  }, [loadSettings]);

  const enrollTenantWithAccessCode = useCallback(async (
    code: string,
  ): Promise<{ success: boolean; message: string }> => {
    const trimmedCode = code.trim();
    if (!trimmedCode) {
      return { success: false, message: "Please enter an access code." };
    }

    try {
      const { db, auth } = initializeFirebaseWithConfig(AUTH_FIREBASE_CONFIG);
      const uid = auth.currentUser?.uid;

      if (!uid) {
        return {
          success: false,
          message: "Please sign in before enrolling in a tenant.",
        };
      }

      const accessCodeDocRef = doc(db, "tenantAccessCodes", trimmedCode);
      const accessCodeSnapshot = await getDoc(accessCodeDocRef);

      if (!accessCodeSnapshot.exists()) {
        return {
          success: false,
          message: "That access code is not valid.",
        };
      }

      const accessCodeData = accessCodeSnapshot.data() as Record<
        string,
        unknown
      >;
      const tenantId = normalizeTenantVisibilityKey(
        accessCodeData.tenantId ?? accessCodeData.tenantID ?? accessCodeData.id,
      );

      if (!tenantId) {
        return {
          success: false,
          message: "This access code is missing a tenant reference.",
        };
      }

      const tenantDocRef = doc(db, "tenants", tenantId);
      const tenantSnapshot = await getDoc(tenantDocRef);
      if (!tenantSnapshot.exists()) {
        return {
          success: false,
          message: "This tenant is no longer available.",
        };
      }

      const userTenantRef = doc(db, "users", uid, "tenants", tenantId);
      const userTenantSnapshot = await getDoc(userTenantRef);
      if (userTenantSnapshot.exists()) {
        return {
          success: true,
          message: "You already have access to this tenant.",
        };
      }

      await setDoc(userTenantRef, {
        tenantId,
        createdAt: new Date().toISOString(),
      });

      await reloadSettings();

      return {
        success: true,
        message: `Access granted to ${tenantSnapshot.data()?.name ?? tenantId}.`,
      };
    } catch (error) {
      console.error("Error enrolling tenant with access code:", error);
      return {
        success: false,
        message: "Unable to enroll in that tenant right now.",
      };
    }
  }, [reloadSettings]);

  const validatePassword = useCallback(
    (configLabel: string, password: string): boolean => {
      const config = availableConfigs.find((c) => c.label === configLabel);
      if (!config) return false;
      if (!config.requiresPassword) return true;
      return config.password === password;
    },
    [availableConfigs],
  );

  /**
   * Syncs the signed-in user to the selected tenancy's directory without
   * blocking selection. Retries quietly with backoff; a newer selection
   * supersedes any in-flight retries.
   */
  const provisionSelectedEndpointUserInBackground = useCallback(
    (config: EndpointConfig) => {
      const generation = ++provisioningGeneration.current;

      void (async () => {
        for (
          let attempt = 0;
          attempt < DIRECTORY_SYNC_RETRY_DELAYS_MS.length;
          attempt++
        ) {
          const waitMs = DIRECTORY_SYNC_RETRY_DELAYS_MS[attempt];
          if (waitMs > 0) {
            await delay(waitMs);
          }
          if (generation !== provisioningGeneration.current) return;

          const { auth } = initializeFirebaseWithConfig(AUTH_FIREBASE_CONFIG);
          if (!auth.currentUser) return;

          try {
            await withTimeout(
              syncCurrentUserToDirectory(AUTH_FIREBASE_CONFIG, config.apiUrl),
              DIRECTORY_SYNC_TIMEOUT_MS,
              "Timed out syncing to the directory.",
            );
            return;
          } catch (error) {
            console.warn(
              `[EndpointSettings] Directory sync attempt ${attempt + 1} failed:`,
              error,
            );
          }
        }

        console.warn(
          `[EndpointSettings] Directory sync for ${config.label} did not succeed after retries.`,
        );
      })();
    },
    [],
  );

  const updateEndpointConfig = useCallback(
    async (configLabel: string, password?: string) => {
      try {
        const config = availableConfigs.find((c) => c.label === configLabel);
        if (!config) {
          throw new Error(`Configuration '${configLabel}' not found`);
        }

        if (config.requiresPassword) {
          if (!password) {
            throw new Error("Password required for this configuration");
          }
          if (!validatePassword(configLabel, password)) {
            throw new Error("Invalid password");
          }
        }

        if (!config.apiUrl) {
          throw new Error("Selected tenancy is missing its API URL.");
        }

        // After sign-out the in-memory config is a placeholder, so fall back to
        // the persisted label to detect a genuine tenancy change.
        const previousLabel = selectedConfig.apiUrl
          ? selectedConfig.label
          : await getStoredEndpointSelectionLabel();
        const oldConfig: EndpointConfig = selectedConfig.apiUrl
          ? selectedConfig
          : { ...EMPTY_ENDPOINT_CONFIG, label: previousLabel ?? "" };

        const settings = { selectedConfigLabel: configLabel };
        await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
        settingsLoadGeneration.current += 1;
        const { auth } = initializeFirebaseWithConfig(AUTH_FIREBASE_CONFIG);
        setIsLoading(false);
        setIsTenantListLoading(false);
        setTenantsLoadedForUid(auth.currentUser?.uid ?? null);
        setSettingsLoadError(null);
        setSelectedConfig(config);
        setHasStoredSelection(true);

        if (previousLabel && previousLabel !== config.label) {
          console.log(
            `[EndpointSettings] Endpoint changed from ${previousLabel} to ${config.label}, triggering callbacks`,
          );
          const callbacks = Array.from(endpointChangeCallbacks.current);
          await Promise.all(
            callbacks.map(async (callback) => {
              try {
                await callback(config, oldConfig);
              } catch (error) {
                console.warn(
                  "[EndpointSettings] Endpoint change callback failed:",
                  error,
                );
              }
            }),
          );
        }

        provisionSelectedEndpointUserInBackground(config);
      } catch (error) {
        console.error("Error saving endpoint config:", error);
        throw error;
      }
    },
    [
      availableConfigs,
      selectedConfig,
      validatePassword,
      provisionSelectedEndpointUserInBackground,
    ],
  );

  const resetToDefault = useCallback(async () => {
    try {
      const fallbackConfig = availableConfigs[0] ?? EMPTY_ENDPOINT_CONFIG;
      await updateEndpointConfig(fallbackConfig.label);
    } catch (error) {
      console.error("Error resetting to default config:", error);
      throw error;
    }
  }, [availableConfigs, updateEndpointConfig]);

  const setAutosaveEnabled = useCallback(async (enabled: boolean) => {
    try {
      setAutosaveEnabledState(enabled);
      const savedSettings = await AsyncStorage.getItem(SETTINGS_KEY);
      const settings = savedSettings ? JSON.parse(savedSettings) : {};
      settings.autosaveEnabled = enabled;
      await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
      console.log(`[Settings] Autosave ${enabled ? "enabled" : "disabled"}`);
    } catch (error) {
      console.error("Error saving autosave setting:", error);
      throw error;
    }
  }, []);

  const registerEndpointChangeCallback = useCallback(
    (
      callback: (
        newConfig: EndpointConfig,
        oldConfig: EndpointConfig,
      ) => Promise<void>,
    ) => {
      endpointChangeCallbacks.current.add(callback);
      return () => {
        endpointChangeCallbacks.current.delete(callback);
      };
    },
    [],
  );

  const requestEndpointSelection = useCallback(
    (request: EndpointSelectionRequest = {}) => {
      for (const callback of endpointSelectionRequestCallbacks.current) {
        try {
          callback(request);
        } catch (error) {
          console.warn(
            "[EndpointSettings] Endpoint selection request callback failed:",
            error,
          );
        }
      }
    },
    [],
  );

  const registerEndpointSelectionRequestCallback = useCallback(
    (callback: (request: EndpointSelectionRequest) => void) => {
      endpointSelectionRequestCallbacks.current.add(callback);
      return () => {
        endpointSelectionRequestCallbacks.current.delete(callback);
      };
    },
    [],
  );

  const value = useMemo<SettingsContextType>(
    () => ({
      serverlessUrl: selectedConfig.apiUrl,
      selectedConfig,
      firebaseConfig: selectedConfig.firebaseConfig,
      updateEndpointConfig,
      enrollTenantWithAccessCode,
      validatePassword,
      resetToDefault,
      isLoading,
      availableConfigs,
      registerEndpointChangeCallback,
      requestEndpointSelection,
      registerEndpointSelectionRequestCallback,
      autosaveEnabled,
      setAutosaveEnabled,
      hasStoredSelection,
      settingsLoadError,
      reloadSettings,
      isTenantListLoading,
      tenantsLoadedForUid,
    }),
    [
      selectedConfig,
      updateEndpointConfig,
      enrollTenantWithAccessCode,
      validatePassword,
      resetToDefault,
      isLoading,
      availableConfigs,
      registerEndpointChangeCallback,
      requestEndpointSelection,
      registerEndpointSelectionRequestCallback,
      autosaveEnabled,
      setAutosaveEnabled,
      hasStoredSelection,
      settingsLoadError,
      reloadSettings,
      isTenantListLoading,
      tenantsLoadedForUid,
    ],
  );

  return (
    <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>
  );
};

export const useSettings = () => {
  const context = useContext(SettingsContext);
  if (!context) {
    throw new Error("useSettings must be used within a SettingsProvider");
  }
  return context;
};
