import { NotifyRecipientUser, UserAccount } from "../types/types";

/**
 * Public user shape returned by the users route.
 */
export interface UsersRouteUser {
  id: string;
  firebase_id?: string | null;
  email: string | null;
  display_name: string | null;
  display_label?: string | null;
  created_at?: string;
}

export interface ProvisionUserRequest {
  id?: string;
  firebase_id?: string;
  provider_uid?: string;
  email?: string | null;
  display_name?: string | null;
}

export interface ProvisionUserResponse {
  success: boolean;
  message?: string;
  data: UsersRouteUser;
}

export class UsersApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "UsersApiError";
    this.status = status;
  }
}

const normalizeEmail = (email: string): string =>
  String(email || "").trim().toLowerCase();

const normalizeOptionalEmail = (email?: string | null): string | undefined => {
  if (typeof email !== "string") {
    return undefined;
  }

  const normalized = normalizeEmail(email);
  return normalized.length > 0 ? normalized : undefined;
};

const parseErrorPayload = async (response: Response): Promise<string> => {
  try {
    const payload = await response.json();
    if (typeof payload?.error === "string" && payload.error.trim().length > 0) {
      return payload.error;
    }
    if (
      typeof payload?.message === "string" &&
      payload.message.trim().length > 0
    ) {
      return payload.message;
    }
  } catch {
    // Fall through to status-based message.
  }

  return `HTTP ${response.status}: ${response.statusText}`;
};

const throwUsersApiError = async (response: Response): Promise<never> => {
  const message = await parseErrorPayload(response);
  throw new UsersApiError(message, response.status);
};

const mapUsersRouteUserToNotifyRecipient = (
  row: UsersRouteUser,
): NotifyRecipientUser => {
  const firebaseUserId = String(row.firebase_id || "").trim();
  const resolvedUserId = firebaseUserId || row.id;
  const email = String(row.email || "").trim();
  const displayName = String(row.display_name || "").trim();
  const displayLabel = String(row.display_label || "").trim();
  const fallbackContact = displayLabel || displayName || resolvedUserId;

  return {
    userId: resolvedUserId,
    // NotifyRecipientUser currently requires a string email value.
    // For provisioned users without email, keep them selectable by using a
    // deterministic label fallback until the shared type is widened.
    email: email || fallbackContact,
    displayName: displayLabel || displayName || email || resolvedUserId,
  };
};

const mapUsersRouteUserToUserAccount = (row: UsersRouteUser): UserAccount => {
  const firebaseUserId = String(row.firebase_id || "").trim();
  const resolvedUserId = firebaseUserId || row.id;
  const email = String(row.email || "").trim();
  const displayName =
    String(row.display_name || "").trim() ||
    String(row.display_label || "").trim() ||
    email ||
    resolvedUserId;

  return {
    // During the firebase_id migration, keep UserAccount.userId aligned with
    // the Firebase auth UID used by the rest of the client.
    userId: resolvedUserId,
    username: email || resolvedUserId,
    displayName,
    createdAt: row.created_at || new Date().toISOString(),
  };
};

/**
 * GET /users
 * Returns all users used by recipient selectors.
 */
export const fetchUsersFromServer = async (
  serverlessUrl: string,
): Promise<NotifyRecipientUser[]> => {
  const response = await fetch(`${serverlessUrl}/users`, {
    method: "GET",
    headers: { "Content-Type": "application/json" },
  });

  if (!response.ok) {
    await throwUsersApiError(response);
  }

  const data = await response.json();
  if (!Array.isArray(data)) {
    throw new UsersApiError("Invalid users response from server.", 500);
  }

  return (data as UsersRouteUser[])
    .map(mapUsersRouteUserToNotifyRecipient)
    .filter((user) => !!user.userId);
};

/**
 * POST /users/provision
 * Creates or updates a user in the users directory table.
 */
export const provisionUserViaUsersRoute = async (
  serverlessUrl: string,
  request: ProvisionUserRequest,
): Promise<UserAccount> => {
  const normalizedEmail = normalizeOptionalEmail(request.email);
  const normalizedDisplayName =
    typeof request.display_name === "string" &&
    request.display_name.trim().length > 0
      ? request.display_name.trim()
      : undefined;

  const response = await fetch(`${serverlessUrl}/users/provision`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      id:
        typeof request.id === "string" && request.id.trim().length > 0
          ? request.id.trim()
          : undefined,
      firebase_id:
        typeof request.firebase_id === "string" &&
        request.firebase_id.trim().length > 0
          ? request.firebase_id.trim()
          : undefined,
      provider_uid:
        typeof request.provider_uid === "string" &&
        request.provider_uid.trim().length > 0
          ? request.provider_uid.trim()
          : undefined,
      email: normalizedEmail,
      display_name: normalizedDisplayName,
    }),
  });

  if (!response.ok) {
    await throwUsersApiError(response);
  }

  const payload = (await response.json()) as ProvisionUserResponse | UsersRouteUser;

  if (payload && typeof payload === "object" && "data" in payload) {
    return mapUsersRouteUserToUserAccount((payload as ProvisionUserResponse).data);
  }

  return mapUsersRouteUserToUserAccount(payload as UsersRouteUser);
};

/**
 * @deprecated The users route no longer supports password login.
 * Use Firebase login helpers in src/api/auth.ts instead.
 */
export const loginViaUsersRoute = async (
  _serverlessUrl: string,
  _request: never,
): Promise<UserAccount> => {
  throw new UsersApiError(
    "POST /users/login is deprecated. Use Firebase auth login instead.",
    410,
  );
};

/**
 * @deprecated Replaced by provisionUserViaUsersRoute.
 */
export const addUserViaUsersRoute = provisionUserViaUsersRoute;
