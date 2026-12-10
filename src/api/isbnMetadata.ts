import { handleApiError } from './utils';

/**
 * Normalised book metadata returned by the /isbn-metadata endpoint.
 */
export interface IsbnMetadataResponse {
  isbn: string;
  title: string | null;
  subtitle: string | null;
  authors: string[];
  publisher: string | null;
  publishedDate: string | null;
  description: string | null;
  pageCount: number | null;
  categories: string[];
  language: string | null;
  coverUrl: string | null;
  previewLink: string | null;
  _source: 'google_books' | 'open_library' | string;
}

/**
 * Fetch book metadata for a given ISBN from the serverless endpoint.
 *
 * @param serverlessUrl - Base API URL from EndpointSettings (e.g. "https://example.com/api")
 * @param isbn - ISBN-10 or ISBN-13 string
 * @returns Normalised metadata object
 * @throws Error if the ISBN is blank, the network request fails, or the server
 *         returns a non-2xx status (including 404 when the ISBN is not found)
 */
export const fetchIsbnMetadata = async (
  serverlessUrl: string,
  isbn: string,
): Promise<IsbnMetadataResponse> => {
  if (!isbn || !isbn.trim()) {
    throw new Error('ISBN is required');
  }

  const url = `${serverlessUrl}/isbn-metadata?isbn=${encodeURIComponent(isbn.trim())}`;
  const response = await fetch(url);
  await handleApiError(response);

  const data: IsbnMetadataResponse = await response.json();
  return data;
};

/**
 * A single entry in the bulk response results array.
 */
export interface BulkIsbnMetadataResult {
  isbn: string;
  found: boolean;
  data: IsbnMetadataResponse | null;
}

/**
 * Response from the POST /isbn-metadata/bulk endpoint.
 */
export interface BulkIsbnMetadataResponse {
  total: number;
  found: number;
  notFound: number;
  results: BulkIsbnMetadataResult[];
}

/**
 * Fetch metadata for multiple ISBNs in one request via the bulk endpoint.
 * The server currently accepts up to 50 ISBNs per call.
 *
 * @param serverlessUrl - Base API URL from EndpointSettings
 * @param isbns - Array of ISBN-10 or ISBN-13 strings
 * @returns Bulk response with per-ISBN found/not-found results
 */
export const fetchIsbnMetadataBulk = async (
  serverlessUrl: string,
  isbns: string[],
  signal?: AbortSignal,
): Promise<BulkIsbnMetadataResponse> => {
  if (!isbns || isbns.length === 0) {
    throw new Error('At least one ISBN is required');
  }

  const url = `${serverlessUrl}/isbn-metadata/bulk`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ isbns }),
    signal,
  });
  await handleApiError(response);

  const data: BulkIsbnMetadataResponse = await response.json();
  return data;
};
