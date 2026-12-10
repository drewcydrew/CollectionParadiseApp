import { initializeApp, getApp, type FirebaseApp } from "@firebase/app";
import { getFirestore, Firestore } from "@firebase/firestore";
import { getStorage, FirebaseStorage } from "@firebase/storage";
import { getFunctions, Functions } from "firebase/functions";
import {
  getAuth,
  initializeAuth,
  getReactNativePersistence,
  type Auth,
} from "firebase/auth";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import type { FirebaseConfig } from "../../config/authConfig";

// Store instances for different configurations
const appInstances = new Map<string, FirebaseApp>();
const dbInstances = new Map<string, Firestore>();
const storageInstances = new Map<string, FirebaseStorage>();
const functionsInstances = new Map<string, Functions>();
const authInstances = new Map<string, Auth>();

// Default configuration (fallback)
const defaultFirebaseConfig: FirebaseConfig = {
  apiKey: "AIzaSyBJe0Y5Q_68CzSk3RRxemW5gmsMBOEsq_Q",
  authDomain: "librarydemo-489ea.firebaseapp.com",
  projectId: "librarydemo-489ea",
  storageBucket: "librarydemo-489ea.firebasestorage.app",
  messagingSenderId: "756911858032",
  appId: "1:756911858032:ios:e42d0e8486319070efafb5",
};

// Initialize Firebase with specific configuration
export function initializeFirebaseWithConfig(config: FirebaseConfig): {
  app: FirebaseApp;
  db: Firestore;
  storage: FirebaseStorage;
  functions: Functions;
  auth: Auth;
} {
  const configKey = config.projectId; // Use project ID as unique key

  // Check if we already have instances for this config
  if (appInstances.has(configKey)) {
    return {
      app: appInstances.get(configKey)!,
      db: dbInstances.get(configKey)!,
      storage: storageInstances.get(configKey)!,
      functions: functionsInstances.get(configKey)!,
      auth: authInstances.get(configKey)!,
    };
  }

  // Initialize new Firebase app instance
  const appName = configKey === defaultFirebaseConfig.projectId ? "[DEFAULT]" : configKey;

  let app: FirebaseApp;
  try {
    // Try to get existing app first
    app = getApp(appName);
  } catch (error) {
    // App doesn't exist, create new one
    app = initializeApp(config, appName);
  }

  // Initialize services
  const db = getFirestore(app);
  const storage = getStorage(app);
  const functions = getFunctions(app);
  let auth: Auth;

  if (Platform.OS === "web") {
    auth = getAuth(app);
  } else {
    try {
      auth = initializeAuth(app, {
        persistence: getReactNativePersistence(AsyncStorage),
      });
    } catch {
      auth = getAuth(app);
    }
  }

  // Store instances
  appInstances.set(configKey, app);
  dbInstances.set(configKey, db);
  storageInstances.set(configKey, storage);
  functionsInstances.set(configKey, functions);
  authInstances.set(configKey, auth);

  return { app, db, storage, functions, auth };
}

// Default exports for backward compatibility
let currentConfig = defaultFirebaseConfig;
let {
  app,
  db,
  storage: storageInstance,
  functions,
  auth: authInstance,
} = initializeFirebaseWithConfig(currentConfig);

// Function to update the current configuration
export function updateFirebaseConfig(newConfig: FirebaseConfig) {
  currentConfig = newConfig;
  const instances = initializeFirebaseWithConfig(newConfig);
  app = instances.app;
  db = instances.db;
  storageInstance = instances.storage;
  functions = instances.functions;
  authInstance = instances.auth;
}

// Export current instances
export { app, db, storageInstance, functions, authInstance };