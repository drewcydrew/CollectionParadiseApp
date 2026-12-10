const MAX_ISBNS_PER_REQUEST = 50;

export interface IsbnPriceEstimate {
  isbn: string;
  title: string | null;
  estimatedPriceAUD: number;
  purchaseLinks: string[];
  confidence: number;
  justification: string;
}

export interface IsbnPriceLookupItem {
  isbn: string;
  title?: string;
  author?: string;
}

export interface IsbnPriceEstimateProgress {
  done: number;
  total: number;
}

const normaliseIsbn = (value: string): string =>
  value.replace(/[\s-]/g, "").toUpperCase();

export const isValidIsbn = (value: string | null | undefined): boolean => {
  if (!value) return false;
  const isbn = normaliseIsbn(value);

  if (/^\d{9}[\dX]$/.test(isbn)) {
    const checksum = [...isbn].reduce((sum, character, index) => {
      const digit = character === "X" ? 10 : Number(character);
      return sum + digit * (10 - index);
    }, 0);
    return checksum % 11 === 0;
  }

  if (/^\d{13}$/.test(isbn)) {
    const checksum = [...isbn].reduce(
      (sum, character, index) =>
        sum + Number(character) * (index % 2 === 0 ? 1 : 3),
      0,
    );
    return checksum % 10 === 0;
  }

  return false;
};

const readErrorMessage = async (response: Response): Promise<string> => {
  try {
    const body = await response.json();
    if (typeof body?.detail === "string") return body.detail;
    if (typeof body?.error === "string") return body.error;
  } catch {
    // Keep the HTTP status available when the server did not return JSON.
  }

  return `Price lookup failed (HTTP ${response.status}).`;
};

const validateEstimate = (
  value: unknown,
  expectedIsbn: string,
): IsbnPriceEstimate => {
  if (!value || typeof value !== "object") {
    throw new Error("The pricing endpoint returned an invalid estimate item.");
  }

  const item = value as Record<string, unknown>;
  const rawPurchaseLinks =
    item.purchaseLinks === undefined ? [] : item.purchaseLinks;
  if (
    typeof item.isbn !== "string" ||
    normaliseIsbn(item.isbn) !== expectedIsbn ||
    (typeof item.title !== "string" && item.title !== null) ||
    (typeof item.title === "string" && !item.title.trim()) ||
    typeof item.estimatedPriceAUD !== "number" ||
    !Number.isFinite(item.estimatedPriceAUD) ||
    item.estimatedPriceAUD < 0 ||
    !Number.isSafeInteger(Math.round(item.estimatedPriceAUD * 100)) ||
    typeof item.confidence !== "number" ||
    !Number.isFinite(item.confidence) ||
    item.confidence < 0 ||
    item.confidence > 1 ||
    typeof item.justification !== "string" ||
    !item.justification.trim() ||
    !Array.isArray(rawPurchaseLinks) ||
    !rawPurchaseLinks.every((link) => typeof link === "string")
  ) {
    throw new Error(
      `The pricing endpoint returned an invalid estimate for ISBN ${expectedIsbn}.`,
    );
  }

  const purchaseLinks = rawPurchaseLinks.map((link) => {
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(link);
    } catch {
      throw new Error(
        `The pricing endpoint returned an invalid purchase URL for ISBN ${expectedIsbn}.`,
      );
    }
    if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") {
      throw new Error(
        `The pricing endpoint returned an unsupported purchase URL for ISBN ${expectedIsbn}.`,
      );
    }

    return parsedUrl.href;
  });

  return {
    isbn: expectedIsbn,
    title: item.title,
    estimatedPriceAUD: item.estimatedPriceAUD,
    purchaseLinks,
    confidence: item.confidence,
    justification: item.justification.trim(),
  };
};

export const fetchIsbnPriceEstimates = async (
  serverlessUrl: string,
  lookups: (string | IsbnPriceLookupItem)[],
  signal?: AbortSignal,
  onProgress?: (progress: IsbnPriceEstimateProgress) => void,
): Promise<IsbnPriceEstimate[]> => {
  const itemsByIsbn = new Map<string, IsbnPriceLookupItem>();
  for (const lookup of lookups) {
    const item = typeof lookup === "string" ? { isbn: lookup } : lookup;
    const isbn = normaliseIsbn(item.isbn);
    if (!itemsByIsbn.has(isbn)) {
      itemsByIsbn.set(isbn, {
        isbn,
        title: item.title?.trim() || undefined,
        author: item.author?.trim() || undefined,
      });
    }
  }
  const uniqueIsbns = [...itemsByIsbn.keys()];
  if (uniqueIsbns.length === 0) {
    throw new Error("At least one ISBN is required for price lookup.");
  }
  if (uniqueIsbns.some((isbn) => !isValidIsbn(isbn))) {
    throw new Error("Every price lookup entry must be a valid ISBN-10 or ISBN-13.");
  }
  const sendItems = [...itemsByIsbn.values()].some(
    (item) => item.title && item.author,
  );

  const estimates: IsbnPriceEstimate[] = [];
  for (let start = 0; start < uniqueIsbns.length; start += MAX_ISBNS_PER_REQUEST) {
    const chunk = uniqueIsbns.slice(start, start + MAX_ISBNS_PER_REQUEST);
    const requestBody = sendItems
      ? {
          items: chunk.map((isbn) => {
            const item = itemsByIsbn.get(isbn)!;
            return item.title && item.author
              ? { isbn, title: item.title, author: item.author }
              : isbn;
          }),
        }
      : { isbns: chunk };
    const requestUrl = `${serverlessUrl}/isbn-price-estimate`;
    console.info(
      `[ISBN Price Estimate] POST ${requestUrl} (batch ${Math.floor(start / MAX_ISBNS_PER_REQUEST) + 1}, ${chunk.length} ISBNs)`,
    );
    const response = await fetch(requestUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(requestBody),
      signal,
    });
    console.info("[ISBN Price Estimate] Response:", {
      status: response.status,
      ok: response.ok,
      contentType: response.headers.get("content-type"),
      responseUrl: response.url || requestUrl,
    });

    if (!response.ok) {
      throw new Error(await readErrorMessage(response));
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      console.error(
        "[ISBN Price Estimate] Response was not valid JSON:",
        response.url || requestUrl,
      );
      throw new Error("The pricing endpoint returned an invalid response.");
    }

    const responseData =
      payload && typeof payload === "object"
        ? (payload as Record<string, unknown>)
        : null;
    const responseItems = Array.isArray(responseData?.items)
      ? responseData.items
      : null;
    const firstItem = responseItems?.[0];
    const firstPurchaseLinks =
      firstItem &&
      typeof firstItem === "object" &&
      Array.isArray((firstItem as Record<string, unknown>).purchaseLinks)
        ? ((firstItem as Record<string, unknown>).purchaseLinks as unknown[])
        : null;
    console.info("[ISBN Price Estimate] Response structure:", {
      keys: responseData ? Object.keys(responseData) : [],
      currency: responseData?.currency,
      expectedItems: chunk.length,
      receivedItems: responseItems?.length ?? null,
      firstItemKeys:
        firstItem && typeof firstItem === "object"
          ? Object.keys(firstItem as Record<string, unknown>)
          : [],
      firstHasPurchaseLinks:
        firstItem && typeof firstItem === "object"
          ? Object.prototype.hasOwnProperty.call(firstItem, "purchaseLinks")
          : false,
      firstPurchaseLinkType: firstPurchaseLinks
        ? typeof firstPurchaseLinks[0]
        : null,
    });

    if (
      !responseData ||
      responseData.currency !== "AUD" ||
      !responseItems ||
      responseItems.length !== chunk.length
    ) {
      console.error("[ISBN Price Estimate] Invalid response structure:", {
        url: response.url || requestUrl,
        currency: responseData?.currency,
        expectedItems: chunk.length,
        receivedItems: responseItems?.length ?? null,
      });
      throw new Error("The pricing endpoint returned an invalid estimate structure.");
    }

    estimates.push(
      ...responseItems.flatMap((item, index) => {
        // The route reports unverified items without a price; skip them.
        if (
          item &&
          typeof item === "object" &&
          typeof (item as Record<string, unknown>).lookupStatus === "string" &&
          (item as Record<string, unknown>).lookupStatus !== "verified"
        ) {
          return [];
        }
        if (
          item &&
          typeof item === "object" &&
          !Object.prototype.hasOwnProperty.call(item, "purchaseLinks")
        ) {
          console.warn(
            `[ISBN Price Estimate] ${response.url || requestUrl} returned an estimate without purchaseLinks for ISBN ${chunk[index]}; keeping the estimate with no purchase links.`,
          );
        }
        try {
          return [validateEstimate(item, chunk[index])];
        } catch (error) {
          console.error("[ISBN Price Estimate] Invalid estimate item:", {
            url: response.url || requestUrl,
            itemIndex: index,
            expectedIsbn: chunk[index],
            receivedIsbn:
              item && typeof item === "object"
                ? (item as Record<string, unknown>).isbn
                : undefined,
            itemKeys:
              item && typeof item === "object"
                ? Object.keys(item as Record<string, unknown>)
                : [],
            error: error instanceof Error ? error.message : error,
          });
          throw error;
        }
      }),
    );
    onProgress?.({
      done: Math.min(start + chunk.length, uniqueIsbns.length),
      total: uniqueIsbns.length,
    });
  }

  return estimates;
};
