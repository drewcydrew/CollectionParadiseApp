import { handleApiError } from './utils';

const MAX_BULK_ENTRIES_PER_REQUEST = 50;

export interface BookMetadataSupplier {
  currency: string;
  priceAUD: number | null;
  purchaseLink: string | null;
}

export interface BookMetadataResponse {
  isbn: string | null;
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
  supplier?: BookMetadataSupplier;
  supplierError?: string;
  _source: 'google_books' | 'open_library' | string;
}

export interface BookMetadataEntry {
  isbn?: string;
  title?: string;
  author?: string;
}

export interface BulkBookMetadataResult {
  isbn: string | null;
  title: string | null;
  author: string | null;
  lookupType: 'isbn' | 'title';
  found: boolean;
  data: BookMetadataResponse | null;
  error?: string;
}

export interface BulkBookMetadataResponse {
  total: number;
  found: number;
  notFound: number;
  results: BulkBookMetadataResult[];
}

export interface BookMetadataRequestOptions {
  includePrice?: boolean;
}

const normalizeEntry = (entry: BookMetadataEntry): BookMetadataEntry => ({
  isbn: entry.isbn?.trim() || undefined,
  title: entry.title?.trim() || undefined,
  author: entry.author?.trim() || undefined,
});

const hasLookupValue = (entry: BookMetadataEntry): boolean => {
  const normalized = normalizeEntry(entry);
  return Boolean(normalized.isbn || normalized.title);
};

export const fetchBookMetadata = async (
  serverlessUrl: string,
  entry: BookMetadataEntry,
  signal?: AbortSignal,
  options: BookMetadataRequestOptions = {},
): Promise<BookMetadataResponse | null> => {
  const normalized = normalizeEntry(entry);
  if (!hasLookupValue(normalized)) {
    throw new Error('ISBN or title is required');
  }

  const params = new URLSearchParams();
  if (normalized.isbn) params.set('isbn', normalized.isbn);
  if (normalized.title) params.set('title', normalized.title);
  if (normalized.author) params.set('author', normalized.author);
  if (options.includePrice) params.set('includePrice', 'true');

  const url = `${serverlessUrl}/book-metadata?${params}`;
  console.info(`[Book Metadata] GET ${url}`);
  const response = await fetch(url, {
    signal,
  });
  if (response.status === 404) return null;
  await handleApiError(response);

  const data: BookMetadataResponse = await response.json();
  return data;
};

export const fetchBookMetadataBulk = async (
  serverlessUrl: string,
  entries: BookMetadataEntry[],
  signal?: AbortSignal,
  options: BookMetadataRequestOptions = {},
): Promise<BulkBookMetadataResponse> => {
  if (entries.length === 0) {
    throw new Error('At least one entry is required');
  }
  if (entries.length > MAX_BULK_ENTRIES_PER_REQUEST) {
    throw new Error(
      `A maximum of ${MAX_BULK_ENTRIES_PER_REQUEST} metadata entries can be requested at once`,
    );
  }

  const lookupEntries = entries.map((entry) => {
    const normalized = normalizeEntry(entry);
    if (normalized.isbn) return { isbn: normalized.isbn };
    if (normalized.title) return { title: normalized.title };
    throw new Error('Each metadata entry must include a title or ISBN');
  });

  const params = new URLSearchParams();
  for (const entry of lookupEntries) {
    params.append('title', entry.title ?? '');
    params.append('isbn', entry.isbn ?? '');
  }
  if (options.includePrice) params.set('includePrice', 'true');

  const baseUrl = serverlessUrl.replace(/\/+$/, '');
  const url = `${baseUrl}/book-metadata/bulk?${params.toString()}`;
  console.info(`[Book Metadata] GET ${url}`);
  const response = await fetch(url, {
    signal,
  });
  await handleApiError(response);

  const data: BulkBookMetadataResponse = await response.json();
  return data;
};