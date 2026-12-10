export interface FirebaseConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  measurementId?: string;
}

export interface GoogleClientIds {
  webClientId?: string;
  iosClientId?: string;
  androidClientId?: string;
}

export type GoogleClientPlatform = "web" | "iOS" | "Android";

const extractProjectNumberFromClientId = (
  clientId?: string,
): string | undefined => {
  const normalized = String(clientId || "").trim();
  if (!normalized) {
    return undefined;
  }

  const [projectNumber] = normalized.split("-", 1);
  return projectNumber?.trim() || undefined;
};

export const validateGoogleClientIdsForFirebaseProject = (
  firebaseConfig: FirebaseConfig,
  googleClientIds: GoogleClientIds,
  platformsToValidate?: readonly GoogleClientPlatform[],
): string[] => {
  const expectedProjectNumber = String(
    firebaseConfig.messagingSenderId || "",
  ).trim();

  const checks: Array<[GoogleClientPlatform, string | undefined]> = [
    ["web", googleClientIds.webClientId],
    ["iOS", googleClientIds.iosClientId],
    ["Android", googleClientIds.androidClientId],
  ];

  const scopedChecks =
    platformsToValidate && platformsToValidate.length > 0
      ? checks.filter(([label]) => platformsToValidate.includes(label))
      : checks;

  const issues: string[] = [];

  for (const [label, clientId] of scopedChecks) {
    const normalized = String(clientId || "").trim();
    if (!normalized) {
      issues.push(`${label} client ID is missing.`);
      continue;
    }

    if (!normalized.endsWith(".apps.googleusercontent.com")) {
      issues.push(
        `${label} client ID format is invalid (must end with .apps.googleusercontent.com).`,
      );
      continue;
    }

    const projectNumber = extractProjectNumberFromClientId(normalized);
    if (!projectNumber) {
      issues.push(`${label} client ID format is invalid.`);
      continue;
    }

    if (expectedProjectNumber && projectNumber !== expectedProjectNumber) {
      issues.push(
        `${label} client ID belongs to project ${projectNumber}, expected ${expectedProjectNumber}.`,
      );
    }
  }

  return issues;
};

export const AUTH_FIREBASE_CONFIG: FirebaseConfig = {
  apiKey: "AIzaSyBgzARLhgEsfr-Ep1X1KY3eL8t7_ut-fqw",
  authDomain: "collectionparadise-44240.firebaseapp.com",
  projectId: "collectionparadise-44240",
  storageBucket: "collectionparadise-44240.firebasestorage.app",
  messagingSenderId: "310413933312",
  appId: "1:310413933312:web:d8371856333c9094a811e5",
  measurementId: "G-5C3MBGMQ8W",
};

// TODO: Replace these IDs with the new collectionparadise-44240 OAuth client IDs
// once they are created in Google Cloud / Firebase Auth provider settings.
export const AUTH_GOOGLE_CLIENT_IDS: GoogleClientIds = {
  webClientId:
    "310413933312-qf83kgmkkl0l6v51v4jrgj79s2r44nus.apps.googleusercontent.com",
  iosClientId:
    "310413933312-inf0hfdd37rmoq96eekepg5a6pfl1lqj.apps.googleusercontent.com",
  androidClientId:
    "310413933312-ggbnjkg0icd7f1lohtojeuo3okb7gk2k.apps.googleusercontent.com",
};
