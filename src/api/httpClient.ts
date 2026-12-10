/**
 * httpClient.ts
 *
 * Shared authentication token store for injecting Bearer tokens into API calls.
 *
 * Usage:
 *   import { setAuthToken, getAuthHeaders } from "./httpClient";
 *
 *   // After login:
 *   setAuthToken(token);
 *
 *   // In any fetch call:
 *   const res = await fetch(url, {
 *     headers: { "Content-Type": "application/json", ...getAuthHeaders() },
 *   });
 */

let _authToken: string | null = null;

/**
 * Store the JWT token to be included in subsequent API requests.
 * Pass `null` to clear the token (logout).
 */
export function setAuthToken(token: string | null): void {
  _authToken = token;
}

/**
 * Returns the Authorization header object if a token is present,
 * or an empty object when no user is logged in.
 *
 * Spread this into fetch headers:
 *   { "Content-Type": "application/json", ...getAuthHeaders() }
 */
export function getAuthHeaders(): Record<string, string> {
  if (_authToken) {
    return { Authorization: `Bearer ${_authToken}` };
  }
  return {};
}

/**
 * Returns true if a token is currently set (user is logged in).
 */
export function hasAuthToken(): boolean {
  return _authToken !== null;
}
