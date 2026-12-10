import type { GoogleAuthTokens } from "./auth";

type GooglePromptResponseLike = {
  type?: string;
  params?: {
    error?: string;
    error_description?: string;
    code?: string;
    id_token?: string;
    access_token?: string;
  };
  authentication?: {
    idToken?: string;
    accessToken?: string;
    tokenType?: string;
  };
};

interface ResolveGoogleTokensOptions {
  response: unknown;
  clientId?: string;
  redirectUri: string;
  codeVerifier?: string;
}

interface GoogleTokenExchangePayload {
  access_token?: string;
  id_token?: string;
  token_type?: string;
  expires_in?: number;
  refresh_token?: string;
  scope?: string;
  error?: string;
  error_description?: string;
}

function toPromptResponseLike(response: unknown): GooglePromptResponseLike {
  return (response ?? {}) as GooglePromptResponseLike;
}

function parseTokenResult(responseLike: GooglePromptResponseLike): GoogleAuthTokens {
  const idToken =
    typeof responseLike.params?.id_token === "string"
      ? responseLike.params.id_token
      : typeof responseLike.authentication?.idToken === "string"
        ? responseLike.authentication.idToken
        : undefined;

  const accessToken =
    typeof responseLike.params?.access_token === "string"
      ? responseLike.params.access_token
      : typeof responseLike.authentication?.accessToken === "string"
        ? responseLike.authentication.accessToken
        : undefined;

  return { idToken, accessToken };
}

function buildFormBody(values: Record<string, string>): string {
  return Object.entries(values)
    .map(([key, value]) => {
      return `${encodeURIComponent(key)}=${encodeURIComponent(value)}`;
    })
    .join("&");
}

async function exchangeAuthorizationCode(options: {
  clientId: string;
  code: string;
  codeVerifier: string;
  redirectUri: string;
}): Promise<GoogleAuthTokens> {
  const body = buildFormBody({
    client_id: options.clientId,
    code: options.code,
    code_verifier: options.codeVerifier,
    grant_type: "authorization_code",
    redirect_uri: options.redirectUri,
  });

  const exchangeResponse = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body,
  });

  let payload: GoogleTokenExchangePayload = {};
  try {
    payload = (await exchangeResponse.json()) as GoogleTokenExchangePayload;
  } catch {
    payload = {};
  }

  if (!exchangeResponse.ok) {
    const providerError =
      typeof payload.error === "string" ? payload.error : undefined;
    const providerDescription =
      typeof payload.error_description === "string"
        ? payload.error_description
        : undefined;

    throw new Error(
      providerError
        ? `Google sign-in could not be completed (${providerError}${providerDescription ? `: ${providerDescription}` : ""}).`
        : "Google sign-in could not be completed. Please try again.",
    );
  }

  const idToken =
    typeof payload.id_token === "string" ? payload.id_token : undefined;
  const accessToken =
    typeof payload.access_token === "string" ? payload.access_token : undefined;

  return { idToken, accessToken };
}

export async function resolveGoogleTokensFromNativePrompt(
  options: ResolveGoogleTokensOptions,
): Promise<GoogleAuthTokens> {
  const responseLike = toPromptResponseLike(options.response);

  const responseType =
    typeof responseLike.type === "string" ? responseLike.type : "unknown";

  if (responseType !== "success") {
    if (responseType === "cancel" || responseType === "dismiss") {
      throw new Error("Google sign-in was cancelled.");
    }
    throw new Error("Google sign-in could not be completed. Please try again.");
  }

  const directTokens = parseTokenResult(responseLike);
  if (directTokens.idToken || directTokens.accessToken) {
    return directTokens;
  }

  const authCode =
    typeof responseLike.params?.code === "string"
      ? responseLike.params.code
      : undefined;

  if (authCode) {
    if (!options.clientId) {
      throw new Error(
        "Google sign-in configuration is incomplete. Please contact support.",
      );
    }

    if (!options.codeVerifier) {
      throw new Error(
        "Google sign-in could not be completed. Please close the app and try again.",
      );
    }

    const exchangedTokens = await exchangeAuthorizationCode({
      clientId: options.clientId,
      code: authCode,
      codeVerifier: options.codeVerifier,
      redirectUri: options.redirectUri,
    });

    if (exchangedTokens.idToken || exchangedTokens.accessToken) {
      return exchangedTokens;
    }
  }

  const responseError =
    typeof responseLike.params?.error === "string"
      ? responseLike.params.error
      : undefined;
  const responseErrorDescription =
    typeof responseLike.params?.error_description === "string"
      ? responseLike.params.error_description
      : undefined;
  const responseCode =
    typeof responseLike.params?.code === "string"
      ? responseLike.params.code
      : undefined;

  throw new Error(
    responseError
      ? `Google sign-in failed (${responseError}${responseErrorDescription ? `: ${responseErrorDescription}` : ""}${responseCode ? `, code ${responseCode}` : ""}).`
      : "Google sign-in could not be completed. Please try again.",
  );
}
