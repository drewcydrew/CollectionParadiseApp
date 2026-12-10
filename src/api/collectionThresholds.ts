export interface CollectionThresholdQuery {
  metric?: string;
  library?: string;
  collection?: string;
}

export interface CollectionThresholdRow {
  id: number;
  metric: string;
  library: string;
  collection: string;
  threshold_value: number;
}

export interface CollectionThresholdResponse {
  success: boolean;
  total: number;
  metrics: string[];
  libraries: string[];
  collections: string[];
  rows: CollectionThresholdRow[];
}

const requestCache = new Map<string, Promise<CollectionThresholdResponse>>();

const buildCacheKey = (serverlessUrl: string, query: CollectionThresholdQuery) =>
  [
    serverlessUrl,
    query.metric ?? "",
    query.library ?? "",
    query.collection ?? "",
  ].join("|");

const normaliseText = (value: string | undefined): string | undefined => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
};

const normaliseRow = (row: any): CollectionThresholdRow => ({
  id: Number(row?.id ?? 0),
  metric: String(row?.metric ?? ""),
  library: String(row?.library ?? ""),
  collection: String(row?.collection ?? ""),
  threshold_value: Number(row?.threshold_value ?? 0),
});

export const fetchCollectionThresholds = async (
  serverlessUrl: string,
  query: CollectionThresholdQuery = {},
): Promise<CollectionThresholdResponse> => {
  const metric = normaliseText(query.metric);
  const library = normaliseText(query.library);
  const collection = normaliseText(query.collection);
  const cacheKey = buildCacheKey(serverlessUrl, { metric, library, collection });

  const cachedRequest = requestCache.get(cacheKey);
  if (cachedRequest) {
    return cachedRequest;
  }

  const request = (async () => {
    let url = `${serverlessUrl}/collection-thresholds?`;

    if (metric) {
      url += `metric=${encodeURIComponent(metric)}&`;
    }
    if (library) {
      url += `library=${encodeURIComponent(library)}&`;
    }
    if (collection) {
      url += `collection=${encodeURIComponent(collection)}&`;
    }

    url = url.replace(/[&?]$/, "");

    const response = await fetch(url);
    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(
        `HTTP ${response.status}: ${errorText || response.statusText}`,
      );
    }

    const data = (await response.json()) as {
      success?: boolean;
      total?: number;
      metrics?: string[];
      libraries?: string[];
      collections?: string[];
      rows?: any[];
    };

    if (data.success !== true) {
      throw new Error("Failed to fetch collection thresholds");
    }

    const rows = Array.isArray(data.rows)
      ? data.rows.map(normaliseRow)
      : [];

    return {
      success: true,
      total: Number(data.total ?? rows.length),
      metrics: Array.isArray(data.metrics) ? data.metrics.map(String) : [],
      libraries: Array.isArray(data.libraries) ? data.libraries.map(String) : [],
      collections: Array.isArray(data.collections)
        ? data.collections.map(String)
        : [],
      rows,
    };
  })();

  requestCache.set(cacheKey, request);

  try {
    return await request;
  } finally {
    requestCache.delete(cacheKey);
  }
};
