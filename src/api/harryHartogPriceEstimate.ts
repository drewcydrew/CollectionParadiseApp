const MAX_TITLES_PER_REQUEST = 5;
const HARRY_HARTOG_ORIGIN = "https://www.harryhartog.com.au";

export interface HarryHartogPriceEstimate {
  queryTitle: string;
  estimatedPriceAUD: number;
  purchaseLinks: string[];
}

export interface HarryHartogPriceProgress {
  done: number;
  total: number;
}

export interface HarryHartogPriceEstimateOptions {
  signal?: AbortSignal;
  onProgress?: (progress: HarryHartogPriceProgress) => void;
}

interface SupplierEstimateItem {
  queryTitle?: unknown;
  title?: unknown;
  priceAUD?: unknown;
  purchaseLink?: unknown;
}

export const normalizeHarryHartogTitle = (title: string): string =>
  title.trim().replace(/\s+/g, " ").toLowerCase();

const readErrorMessage = async (response: Response): Promise<string> => {
  try {
    const body: unknown = await response.json();
    if (
      body &&
      typeof body === "object" &&
      "detail" in body &&
      typeof body.detail === "string" &&
      body.detail.trim()
    ) {
      return body.detail;
    }
  } catch {
    // Preserve a useful HTTP error when the endpoint response is not JSON.
  }
  return `Supplier price lookup failed (HTTP ${response.status}).`;
};

const parseSupplierEstimateItem = (
  value: unknown,
  expectedTitle: string,
): HarryHartogPriceEstimate | null => {
  if (!value || typeof value !== "object") {
    throw new Error("The supplier-estimate endpoint returned an invalid item.");
  }

  const item = value as SupplierEstimateItem;
  if (
    typeof item.queryTitle !== "string" ||
    normalizeHarryHartogTitle(item.queryTitle) !==
      normalizeHarryHartogTitle(expectedTitle)
  ) {
    throw new Error(
      `The supplier-estimate endpoint returned an unexpected title for "${expectedTitle}".`,
    );
  }

  const isNoMatch =
    item.title === null &&
    item.priceAUD === null &&
    item.purchaseLink === null;
  if (isNoMatch) return null;

  if (
    typeof item.title !== "string" ||
    !item.title.trim() ||
    typeof item.priceAUD !== "number" ||
    !Number.isFinite(item.priceAUD) ||
    item.priceAUD < 0 ||
    !Number.isSafeInteger(Math.round(item.priceAUD * 100)) ||
    typeof item.purchaseLink !== "string" ||
    !item.purchaseLink.trim()
  ) {
    throw new Error(
      `The supplier-estimate endpoint returned an invalid result for "${expectedTitle}".`,
    );
  }

  let purchaseUrl: URL;
  try {
    purchaseUrl = new URL(item.purchaseLink);
  } catch {
    throw new Error(
      `The supplier-estimate endpoint returned an invalid purchase URL for "${expectedTitle}".`,
    );
  }
  if (
    (purchaseUrl.protocol !== "https:" && purchaseUrl.protocol !== "http:") ||
    purchaseUrl.hostname !== new URL(HARRY_HARTOG_ORIGIN).hostname ||
    purchaseUrl.port
  ) {
    throw new Error(
      `The supplier-estimate endpoint returned an unsupported purchase URL for "${expectedTitle}".`,
    );
  }

  return {
    queryTitle: item.queryTitle,
    estimatedPriceAUD: item.priceAUD,
    purchaseLinks: [purchaseUrl.href],
  };
};

const fetchSupplierEstimateBatch = async (
  serverlessUrl: string,
  titles: Array<[string, string]>,
  signal?: AbortSignal,
): Promise<Map<string, HarryHartogPriceEstimate>> => {
  const requestTitles = new Map<
    string,
    { title: string; lookupTitles: Array<[string, string]> }
  >();
  for (const [lookupTitle, title] of titles) {
    const supplierTitle = title.replace(/,/g, "").trim();
    const normalizedSupplierTitle = normalizeHarryHartogTitle(supplierTitle);
    if (!normalizedSupplierTitle) continue;

    const existing = requestTitles.get(normalizedSupplierTitle);
    if (existing) {
      existing.lookupTitles.push([lookupTitle, title]);
    } else {
      requestTitles.set(normalizedSupplierTitle, {
        title: supplierTitle,
        lookupTitles: [[lookupTitle, title]],
      });
    }
  }
  if (requestTitles.size === 0) return new Map();

  const supplierTitles = [...requestTitles.values()].map(({ title }) => title);
  const url = new URL(`${serverlessUrl}/supplier-estimate`);
  url.searchParams.set("titles", supplierTitles.join(","));
  console.log(`[Harry Hartog] GET ${url.toString()}`);
  const response = await fetch(url, {
    method: "GET",
    headers: {
      Accept: "application/json",
    },
    signal,
  });
  if (!response.ok) {
    throw new Error(await readErrorMessage(response));
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new Error("The supplier-estimate endpoint returned invalid JSON.");
  }
  if (!body || typeof body !== "object") {
    throw new Error("The supplier-estimate endpoint returned an invalid response.");
  }
  const payload = body as { currency?: unknown; items?: unknown };
  if (payload.currency !== "AUD" || !Array.isArray(payload.items)) {
    throw new Error(
      "The supplier-estimate endpoint returned an invalid response structure.",
    );
  }
  if (payload.items.length !== supplierTitles.length) {
    throw new Error(
      "The supplier-estimate endpoint returned an unexpected number of results.",
    );
  }

  const expectedTitles = new Map(
    [...requestTitles.entries()].map(([normalizedTitle, requestTitle]) => [
      normalizedTitle,
      requestTitle.title,
    ]),
  );
  const estimates = new Map<string, HarryHartogPriceEstimate>();
  for (const value of payload.items) {
    if (!value || typeof value !== "object") {
      throw new Error("The supplier-estimate endpoint returned an invalid item.");
    }
    const queryTitle = (value as SupplierEstimateItem).queryTitle;
    if (typeof queryTitle !== "string") {
      throw new Error(
        "The supplier-estimate endpoint returned an item without a query title.",
      );
    }
    const normalizedTitle = normalizeHarryHartogTitle(queryTitle);
    const expectedTitle = expectedTitles.get(normalizedTitle);
    if (!expectedTitle || estimates.has(normalizedTitle)) {
      throw new Error(
        "The supplier-estimate endpoint returned an unexpected or duplicate title.",
      );
    }

    const estimate = parseSupplierEstimateItem(value, expectedTitle);
    if (estimate) {
      for (const [lookupTitle, originalTitle] of
        requestTitles.get(normalizedTitle)?.lookupTitles ?? []) {
        estimates.set(lookupTitle, {
          ...estimate,
          queryTitle: originalTitle,
        });
      }
    }
  }
  return estimates;
};

export const fetchHarryHartogPriceEstimates = async (
  serverlessUrl: string,
  titles: string[],
  options: HarryHartogPriceEstimateOptions = {},
): Promise<Record<string, HarryHartogPriceEstimate>> => {
  const { signal, onProgress } = options;
  const uniqueTitles = new Map<string, string>();
  for (const title of titles) {
    const trimmedTitle = title.trim();
    const normalizedTitle = normalizeHarryHartogTitle(trimmedTitle);
    if (normalizedTitle && !uniqueTitles.has(normalizedTitle)) {
      if (trimmedTitle.length > 300) {
        throw new Error(
          "Harry Hartog title searches must be 300 characters or fewer.",
        );
      }
      uniqueTitles.set(normalizedTitle, trimmedTitle);
    }
  }
  const lookupTitles = [...uniqueTitles.entries()];
  if (lookupTitles.length === 0) {
    throw new Error("At least one title is required for Harry Hartog lookup.");
  }

  const estimates: Record<string, HarryHartogPriceEstimate> = {};
  for (
    let start = 0;
    start < lookupTitles.length;
    start += MAX_TITLES_PER_REQUEST
  ) {
    if (signal?.aborted) {
      const error = new Error("The request was aborted.");
      error.name = "AbortError";
      throw error;
    }
    const batch = lookupTitles.slice(start, start + MAX_TITLES_PER_REQUEST);
    const batchEstimates = await fetchSupplierEstimateBatch(
      serverlessUrl,
      batch,
      signal,
    );
    for (const [normalizedTitle, estimate] of batchEstimates) {
      estimates[normalizedTitle] = estimate;
    }
    onProgress?.({
      done: Math.min(start + batch.length, lookupTitles.length),
      total: lookupTitles.length,
    });
  }
  return estimates;
};
