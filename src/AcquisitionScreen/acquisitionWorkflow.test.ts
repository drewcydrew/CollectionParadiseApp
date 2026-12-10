import { test } from "node:test";
import assert from "node:assert/strict";
import { fetchAcquisitionsSearch, type AcquisitionResultBook } from "../api/acquisitionsSearch";
import {
  fetchBookMetadataBulk,
  type BookMetadataResponse,
} from "../api/bookMetadata";
import { fetchIsbnPriceEstimates, isValidIsbn } from "../api/isbnPriceEstimate";
import {
  fetchHarryHartogPriceEstimates,
  type HarryHartogPriceEstimate,
} from "../api/harryHartogPriceEstimate";
import { extractLibraryOptions, filterGroupedHoldings, groupHoldingItems, withFilteredHoldingCopies } from "./holdingsUtils";
import { parseEntryLines } from "../utils/acquisitionEntries";
import {
  buildSupplierEmailDraft,
  buildSupplierEmailUrl,
  buildPurchaseListCsv,
  convertShoppingListToBooks,
  getPurchasePriceSummary,
  resolvePurchaseEntries,
  sortPurchaseEntries,
  validateSelectedHoldingsHydration,
} from "./acquisitionExportUtils";
import {
  createInitialHoldingSelections,
  deriveAcquisitionRequirements,
  forceSelectAllHoldingSelections,
  getAcquisitionEntryKey,
  getHoldingSelectionReason,
  normalizeAcquisitionEntries,
  parseAcquisitionQuantity,
  removeAcquisitionRequest,
  setAcquisitionRequestQuantity,
  toggleAllVisibleHoldingSelections,
  toggleHoldingSelection,
} from "./quotaUtils";

const request = { isbn: "0123456789", title: "A title", qty: 4 };
const copy = (barcode: string, status = "AVAILABLE", input = request): AcquisitionResultBook => ({
  Title: input.title,
  Author: "An author",
  input,
  matchType: "isbn",
  humeLibraryData: { item_barcode: barcode, item_status: status },
});

test("bulk metadata GET prefers ISBNs, falls back to titles, and requests prices when enabled", async (context) => {
  let requestUrl: URL | undefined;
  let requestMethod: string | undefined;
  context.mock.method(
    globalThis,
    "fetch",
    async (input: string | URL | Request, options?: RequestInit) => {
      requestUrl = new URL(String(input));
      requestMethod = options?.method ?? "GET";
      return new Response(JSON.stringify({
        total: 3,
        found: 3,
        notFound: 0,
        results: [],
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    },
  );

  await fetchBookMetadataBulk("https://mock.invalid/api/", [
    { title: "  Sixty-Seven Days ", isbn: "9781760146252", author: "Ignored Author" },
    { isbn: "9780306406157" },
    { title: " A title " },
  ], undefined, { includePrice: true });

  assert.equal(requestMethod, "GET");
  assert.ok(requestUrl);
  assert.equal(
    requestUrl.origin + requestUrl.pathname,
    "https://mock.invalid/api/book-metadata/bulk",
  );
  assert.deepEqual(requestUrl.searchParams.getAll("title"), [
    "",
    "",
    "A title",
  ]);
  assert.deepEqual(requestUrl.searchParams.getAll("isbn"), [
    "9781760146252",
    "9780306406157",
    "",
  ]);
  assert.equal(requestUrl.searchParams.get("includePrice"), "true");
  assert.equal(requestUrl.searchParams.has("author"), false);
});

test("four requested and three selected leaves one purchase, with live toggles", () => {
  const books = [copy("1"), copy("2"), copy("3")];
  const selected = createInitialHoldingSelections([request], books);
  assert.equal(deriveAcquisitionRequirements([request], selected)[0].missingQty, 1);
  const fewer = toggleHoldingSelection(selected, request, books[0]);
  assert.equal(deriveAcquisitionRequirements([request], fewer)[0].missingQty, 2);
  assert.deepEqual(toggleHoldingSelection(fewer, request, books[0]), selected);
});

test("duplicate requests combine quantities and normalized ISBN keys", () => {
  const entries = normalizeAcquisitionEntries([
    { ...request, isbn: "0-12345678-9", qty: 2 }, { ...request, qty: 3 },
  ]);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].qty, 5);
  assert.equal(getAcquisitionEntryKey(entries[0]), getAcquisitionEntryKey(request));
});

test("duplicate barcodes never increase fulfilment and extra copies are capped", () => {
  const books = [copy("1"), copy("1"), copy("2"), copy("3"), copy("4"), copy("5")];
  const selected = createInitialHoldingSelections([request], books);
  assert.equal(Object.keys(selected).length, 4);
  assert.equal(deriveAcquisitionRequirements([request], selected)[0].missingQty, 0);
  assert.equal(toggleHoldingSelection(selected, request, copy("5")), selected);
});

test("barcoded copies remain selectable regardless of legacy status strings, while missing barcodes stay blocked", () => {
  const books = [copy("1", "ON-LOAN"), copy("2", "MISSING"), copy("3", "LOST-ASSUM"), copy("4", "UNKNOWN"), copy("")];
  const selected = createInitialHoldingSelections([request], books);
  assert.deepEqual(selected, { 1: getAcquisitionEntryKey(request), 2: getAcquisitionEntryKey(request), 3: getAcquisitionEntryKey(request), 4: getAcquisitionEntryKey(request) });
  assert.equal(Object.keys(toggleHoldingSelection(selected, request, copy("5"))).length, 4);
  assert.equal(toggleHoldingSelection(selected, request, copy("")), selected);
  assert.equal(getHoldingSelectionReason(copy(""), request, {}), "This copy has no barcode, so it cannot be included.");
  assert.equal(getHoldingSelectionReason(copy("3", "LOST-ASSUM"), request, { 3: "isbn:OTHER" }), "This copy is already assigned to a different request.");
});

test("one physical copy cannot fulfil overlapping distinct requests", () => {
  const other = { ...request, isbn: "123456789X", qty: 1 };
  const selected = createInitialHoldingSelections([request, other], [copy("1"), copy("1", "AVAILABLE", other)]);
  assert.equal(Object.keys(selected).length, 1);
  assert.equal(toggleHoldingSelection(selected, other, copy("1", "AVAILABLE", other)), selected);
});

test("bulk toggle always operates as select-possible or deselect-visible without requiring a fully eligible filtered set", () => {
  const books = [copy("1"), copy("2", "MISSING"), copy(""), copy("3")];
  const key = getAcquisitionEntryKey(request);
  assert.deepEqual(toggleAllVisibleHoldingSelections({}, [request], books), {
    1: key,
    2: key,
    3: key,
  });
  assert.deepEqual(toggleAllVisibleHoldingSelections({ 1: key }, [request], books), {});
});

test("over-quantity mode allows individual selection beyond the requested quantity", () => {
  const limitedRequest = { ...request, qty: 1 };
  const books = [copy("1"), copy("2")];
  const selected = createInitialHoldingSelections([limitedRequest], books);

  assert.notEqual(
    getHoldingSelectionReason(books[1], limitedRequest, selected),
    null,
  );
  assert.equal(
    getHoldingSelectionReason(books[1], limitedRequest, selected, undefined, true),
    null,
  );
  assert.deepEqual(
    toggleHoldingSelection(selected, limitedRequest, books[1], true),
    {
      1: getAcquisitionEntryKey(limitedRequest),
      2: getAcquisitionEntryKey(limitedRequest),
    },
  );
});

test("bulk over-quantity mode selects every target copy and toggles them off together", () => {
  const limitedRequest = { ...request, qty: 1 };
  const books = [copy("1"), copy("2"), copy("3")];
  const key = getAcquisitionEntryKey(limitedRequest);
  assert.deepEqual(
    toggleAllVisibleHoldingSelections({}, [limitedRequest], books),
    { 1: key },
  );
  const selected = toggleAllVisibleHoldingSelections(
    {},
    [limitedRequest],
    books,
    true,
  );

  assert.deepEqual(selected, { 1: key, 2: key, 3: key });
  assert.deepEqual(
    toggleAllVisibleHoldingSelections(
      selected,
      [limitedRequest],
      books,
      true,
    ),
    {},
  );
});

test("force select all includes every barcoded copy without quotas and preserves existing ownership", () => {
  const limitedRequest = { ...request, qty: 1 };
  const secondRequest = { isbn: "123456789X", title: "Another title", qty: 1 };
  const books = [
    copy("1"),
    copy("2", "ON-LOAN"),
    copy("3", "MISSING"),
    copy("4", "LOST", secondRequest),
    copy("", "AVAILABLE"),
    copy("1", "AVAILABLE", secondRequest),
  ];
  const firstKey = getAcquisitionEntryKey(request);
  const secondKey = getAcquisitionEntryKey(secondRequest);

  assert.deepEqual(
    forceSelectAllHoldingSelections(
      { 4: secondKey },
      [limitedRequest, secondRequest],
      books,
    ),
    { 1: firstKey, 2: firstKey, 3: firstKey, 4: secondKey },
  );
});

test("conflicting status rows still resolve to the same physical copy when it is barcoded", () => {
  assert.deepEqual(createInitialHoldingSelections([request], [copy("1"), copy("1", "MISSING")]), {
    1: getAcquisitionEntryKey(request),
  });
});

test("quantities accept only safe positive whole numbers, with blank defaulting to one", () => {
  for (const value of ["", undefined, null, " "]) assert.equal(parseAcquisitionQuantity(value), 1);
  for (const value of [0, -1, "2.5", "2books", Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(parseAcquisitionQuantity(value), null);
  }
  assert.equal(parseAcquisitionQuantity("3"), 3);
  assert.throws(() => normalizeAcquisitionEntries([{ ...request, qty: 1.5 }]));
});

test("holdings preserve request associations but deduplicate copies inside a title", () => {
  const other = { ...request, isbn: "123456789X" };
  const groups = groupHoldingItems([copy("1"), copy("1"), copy("1", "AVAILABLE", other)]);
  assert.equal(groups.length, 2);
  assert.equal(groups[0].entryKey, getAcquisitionEntryKey(request));
  assert.equal(groups[0].allCopies.length, 1);
  assert.equal(groups[0].allCopies[0].id, "1");
});

test("four-column imports preserve quantities and reject malformed numeric values", () => {
  const entries = parseEntryLines('ISBN,Author,Title,Quantity\r\n0123456789,"Author, First","A title",3');
  assert.equal(entries.length, 1);
  assert.equal(entries[0].qty, 3);
  assert.equal(entries[0].author, "Author, First");
  for (const invalid of ["2.5", "-1", "0", "2books"]) {
    assert.ok(Number.isNaN(parseEntryLines(`0123456789,Author,Title,${invalid}`)[0].qty));
  }
});

test("purchase outputs exclude deleted requests, preserve edited metadata and sort independently of visibility", () => {
  const other = { isbn: "123456789X", title: "B title", qty: 2 };
  const remaining = removeAcquisitionRequest(
    [request, other],
    {},
    getAcquisitionEntryKey(other),
  );
  const requirements = deriveAcquisitionRequirements(remaining.entries, remaining.selected);
  const rows = resolvePurchaseEntries(requirements, {
    [requirements[0]._key]: { title: "Edited title", author: "" },
  }, {}, []);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].missingQty, 4);
  assert.equal(rows[0].title, "Edited title");
  assert.equal(rows[0].author, "");
  const all = resolvePurchaseEntries(deriveAcquisitionRequirements([request, other], {}), {}, {}, []);
  assert.equal(all.length, 2);
  assert.equal(sortPurchaseEntries(all, { field: "title", dir: "desc" }, {})[0].title, "B title");
});

test("purchase entries use a valid metadata ISBN when the input ISBN is invalid", () => {
  const invalidIsbnRequest = {
    isbn: "9781760146253",
    title: "Sixty-Seven Days",
    qty: 1,
  };
  const requirement = deriveAcquisitionRequirements([invalidIsbnRequest], {})[0];
  const metadata: BookMetadataResponse = {
    isbn: "9781760146252",
    title: "Sixty-Seven Days",
    subtitle: null,
    authors: ["Yvonne Weldon"],
    publisher: "Penguin Group Australia",
    publishedDate: "2022-07-05",
    description: null,
    pageCount: 339,
    categories: ["Fiction"],
    language: "en",
    coverUrl: null,
    previewLink: null,
    _source: "google_books",
  };

  assert.equal(isValidIsbn(invalidIsbnRequest.isbn), false);
  assert.equal(isValidIsbn(metadata.isbn), true);
  assert.equal(
    resolvePurchaseEntries(
      [requirement],
      {},
      { [requirement._key]: metadata },
      [],
    )[0].isbn,
    metadata.isbn,
  );
});

test("request quantity changes never drop below collected copies", () => {
  const key = getAcquisitionEntryKey(request);
  const selected = { a: key, b: key };
  const lowered = setAcquisitionRequestQuantity([request], key, 1, selected);
  assert.equal(lowered[0].qty, 2);
  const raised = setAcquisitionRequestQuantity([request], key, 6, selected);
  assert.equal(raised[0].qty, 6);
  const removed = removeAcquisitionRequest([request], selected, key);
  assert.equal(removed.entries.length, 0);
  assert.deepEqual(removed.selected, {});
});

test("CSV preserves ISBN strings, quantities, Unicode, quoting and formula protection", () => {
  const entries = deriveAcquisitionRequirements([{ ...request, title: 'A, "quoted"\r\nCaf\u00e9', author: "=SUM(A1)" }], {});
  const csv = buildPurchaseListCsv(entries);
  assert.ok(csv.startsWith("\uFEFFISBN,Author,Title,Quantity\r\n0123456789,'=SUM(A1),"));
  assert.ok(csv.includes('"A, ""quoted""\r\nCaf\u00e9",4'));
  const parsed = parseEntryLines(csv);
  assert.equal(parsed[0].isbn, "0123456789");
  assert.equal(parsed[0].qty, 4);
  assert.equal(parsed[0].title, entries[0].title);
  assert.ok(!buildPurchaseListCsv(entries, false, false).includes("\uFEFF"));
});

test("price estimate API validates ISBNs, chunks at 50, and reports progress", async (context) => {
  const makeIsbn = (sequence: number) => {
    const body = `978${String(sequence).padStart(9, "0")}`;
    const sum = [...body].reduce(
      (total, digit, index) =>
        total + Number(digit) * (index % 2 === 0 ? 1 : 3),
      0,
    );
    return `${body}${(10 - (sum % 10)) % 10}`;
  };
  const isbns = Array.from({ length: 51 }, (_, index) => makeIsbn(index));
  assert.ok(isbns.every(isValidIsbn));

  const batches: number[] = [];
  const progress: { done: number; total: number }[] = [];
  context.mock.method(globalThis, "fetch", async (_url: string, options: RequestInit) => {
    const body = JSON.parse(String(options.body));
    batches.push(body.isbns.length);
    return new Response(JSON.stringify({
      currency: "AUD",
      items: body.isbns.map((isbn: string) => ({
        isbn,
        title: "A title",
        estimatedPriceAUD: 12.5,
        confidence: 0.9,
        justification: "A matching Australian listing was found.",
        purchaseLinks: ["https://shop.example/book"],
      })),
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  });

  const estimates = await fetchIsbnPriceEstimates(
    "https://mock.invalid/api",
    [...isbns, isbns[0]],
    undefined,
    (update) => progress.push(update),
  );
  assert.deepEqual(batches, [50, 1]);
  assert.deepEqual(progress, [
    { done: 50, total: 51 },
    { done: 51, total: 51 },
  ]);
  assert.equal(estimates.length, 51);
  assert.equal(estimates[0].purchaseLinks[0], "https://shop.example/book");
});

test("price estimate API surfaces endpoint errors", async (context) => {
  context.mock.method(globalThis, "fetch", async () =>
    new Response(JSON.stringify({ detail: "Pricing is unavailable." }), {
      status: 503,
      headers: { "Content-Type": "application/json" },
    }),
  );
  await assert.rejects(
    fetchIsbnPriceEstimates("https://mock.invalid/api", ["9780306406157"]),
    /Pricing is unavailable\./,
  );
});

test("price estimate API accepts legacy estimates without per-item links", async (context) => {
  const warnings: unknown[][] = [];
  context.mock.method(console, "warn", (...args: unknown[]) => {
    warnings.push(args);
  });
  context.mock.method(globalThis, "fetch", async () =>
    new Response(JSON.stringify({
      currency: "AUD",
      items: [
        {
          isbn: "9780306406157",
          title: "A title",
          estimatedPriceAUD: 12.5,
          confidence: 0.9,
          justification: "A matching listing was found.",
        },
        {
          isbn: "9780143038252",
          title: "A title",
          estimatedPriceAUD: 12.5,
          confidence: 0.9,
          justification: "A matching listing was found.",
          purchaseLinks: [],
        },
      ],
      sources: [{ title: "Shared source", url: "https://shop.example/book" }],
    }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    }),
  );
  const estimates = await fetchIsbnPriceEstimates(
    "https://mock.invalid/api",
    ["9780306406157", "9780143038252"],
  );
  assert.deepEqual(estimates.map((estimate) => estimate.purchaseLinks), [[], []]);
  assert.equal(warnings.length, 1);
  assert.match(String(warnings[0][0]), /without purchaseLinks/);
  assert.match(String(warnings[0][0]), /9780306406157/);
});

test("price estimate API rejects malformed purchase links when present", async (context) => {
  context.mock.method(globalThis, "fetch", async () =>
    new Response(JSON.stringify({
      currency: "AUD",
      items: [{
        isbn: "9780306406157",
        title: "A title",
        estimatedPriceAUD: 12.5,
        confidence: 0.9,
        justification: "A matching listing was found.",
        purchaseLinks: [42],
      }],
    }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    }),
  );
  await assert.rejects(
    fetchIsbnPriceEstimates("https://mock.invalid/api", ["9780306406157"]),
    /invalid estimate for ISBN/,
  );
});

test("price estimate API rejects unsupported purchase URL protocols", async (context) => {
  context.mock.method(globalThis, "fetch", async () =>
    new Response(JSON.stringify({
      currency: "AUD",
      items: [{
        isbn: "9780306406157",
        title: "A title",
        estimatedPriceAUD: 12.5,
        confidence: 0.9,
        justification: "A matching listing was found.",
        purchaseLinks: ["javascript:alert(1)"],
      }],
    }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    }),
  );
  await assert.rejects(
    fetchIsbnPriceEstimates("https://mock.invalid/api", ["9780306406157"]),
    /unsupported purchase URL/,
  );
});

test("purchase CSV optionally exports estimate and purchase-link columns", () => {
  const entries = deriveAcquisitionRequirements([request], {});
  const entry = entries[0];
  const estimates = {
    [entry._key]: {
      isbn: "0123456789",
      title: "A title",
      estimatedPriceAUD: 12.5,
      confidence: 0.9,
      justification: "A matching listing was found.",
      purchaseLinks: ["https://shop.example/book?x=1,y=2"],
    },
  };
  const csv = buildPurchaseListCsv(entries, true, true, estimates);
  assert.ok(csv.startsWith(
    "\uFEFFISBN,Author,Title,Quantity,Estimated Price (AUD),Purchase Links\r\n",
  ));
  assert.ok(csv.includes('4,12.50,"https://shop.example/book?x=1,y=2"'));
  assert.ok(buildPurchaseListCsv(entries, true, true, {
    [entry._key]: { ...estimates[entry._key], purchaseLinks: [] },
  }).includes("4,12.50,\r\n"));
  assert.equal(
    buildPurchaseListCsv(entries, false, false),
    "0123456789,,A title,4\r\n",
  );
});

test("Harry Hartog supplier API GETs title batches and maps matched and null results", async (context) => {
  const requests: { url: string; options: RequestInit }[] = [];
  context.mock.method(
    globalThis,
    "fetch",
    async (input: string | URL | Request, options: RequestInit) => {
      requests.push({ url: String(input), options });
      return new Response(JSON.stringify({
        currency: "AUD",
        items: [
          {
            queryTitle: "War & Peace: Original Version",
            title: "War and Peace",
            priceAUD: 22.99,
            purchaseLink: "https://www.harryhartog.com.au/products/war-and-peace",
          },
          {
            queryTitle: "Unavailable title",
            title: null,
            priceAUD: null,
            purchaseLink: null,
          },
        ],
        executionTimeMs: 40,
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    },
  );

  const progress: { done: number; total: number }[] = [];
  const estimates = await fetchHarryHartogPriceEstimates(
    "https://mock.invalid/api",
    [
      "  War, & Peace: Original Version  ",
      "war, & peace: original version",
      "Unavailable title",
    ],
    { onProgress: (update) => progress.push(update) },
  );
  assert.equal(requests.length, 1);
  const requestUrl = new URL(requests[0].url);
  assert.equal(
    requestUrl.origin + requestUrl.pathname,
    "https://mock.invalid/api/supplier-estimate",
  );
  assert.equal(
    requestUrl.searchParams.get("titles"),
    "War & Peace: Original Version,Unavailable title",
  );
  assert.equal(requests[0].options.method, "GET");
  assert.equal(
    (requests[0].options.headers as Record<string, string>)["Accept"],
    "application/json",
  );
  assert.equal(requests[0].options.body, undefined);
  assert.deepEqual(estimates["war, & peace: original version"], {
    queryTitle: "War, & Peace: Original Version",
    estimatedPriceAUD: 22.99,
    purchaseLinks: ["https://www.harryhartog.com.au/products/war-and-peace"],
  });
  assert.equal(estimates["unavailable title"], undefined);
  assert.deepEqual(progress, [{ done: 2, total: 2 }]);
});

test("Harry Hartog supplier API sequentially chunks requests at five unique titles", async (context) => {
  const batchSizes: number[] = [];
  let activeRequests = 0;
  let maxConcurrentRequests = 0;
  context.mock.method(
    globalThis,
    "fetch",
    async (input: string | URL | Request) => {
      const url = new URL(String(input));
      const titles = url.searchParams.get("titles")?.split(",") ?? [];
      batchSizes.push(titles.length);
      activeRequests += 1;
      maxConcurrentRequests = Math.max(maxConcurrentRequests, activeRequests);
      await new Promise((resolve) => setTimeout(resolve, 0));
      activeRequests -= 1;
      return new Response(JSON.stringify({
        currency: "AUD",
        items: titles.map((queryTitle) => ({
          queryTitle,
          title: null,
          priceAUD: null,
          purchaseLink: null,
        })),
        executionTimeMs: 10,
      }), { status: 200 });
    },
  );
  const progress: { done: number; total: number }[] = [];
  const titles = Array.from({ length: 11 }, (_, index) => `Title ${index}`);
  assert.deepEqual(
    await fetchHarryHartogPriceEstimates(
      "https://mock.invalid/api",
      titles,
      { onProgress: (update) => progress.push(update) },
    ),
    {},
  );
  assert.deepEqual(batchSizes, [5, 5, 1]);
  assert.equal(maxConcurrentRequests, 1);
  assert.deepEqual(progress, [
    { done: 5, total: 11 },
    { done: 10, total: 11 },
    { done: 11, total: 11 },
  ]);
});

test("Harry Hartog supplier API surfaces route errors and rejects malformed results", async (context) => {
  let response = new Response(JSON.stringify({ detail: "Supplier lookup failed." }), {
    status: 502,
    headers: { "Content-Type": "application/json" },
  });
  context.mock.method(globalThis, "fetch", async () => response);
  await assert.rejects(
    fetchHarryHartogPriceEstimates("https://mock.invalid/api", ["A title"]),
    /Supplier lookup failed\./,
  );

  response = new Response(JSON.stringify({
    currency: "AUD",
    items: [{
      queryTitle: "A title",
      title: "A title",
      priceAUD: 20,
      purchaseLink: "https://example.com/not-hartog",
    }],
  }), { status: 200 });
  await assert.rejects(
    fetchHarryHartogPriceEstimates("https://mock.invalid/api", ["A title"]),
    /unsupported purchase URL/,
  );
});

test("Harry Hartog supplier API rejects malformed structure and honors aborts", async (context) => {
  let fetchCount = 0;
  context.mock.method(globalThis, "fetch", async () => {
    fetchCount += 1;
    return new Response(JSON.stringify({
      currency: "USD",
      items: [],
    }), { status: 200 });
  });
  await assert.rejects(
    fetchHarryHartogPriceEstimates("https://mock.invalid/api", ["A title"]),
    /invalid response structure/,
  );

  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    fetchHarryHartogPriceEstimates(
      "https://mock.invalid/api",
      ["A title"],
      { signal: controller.signal },
    ),
    { name: "AbortError" },
  );
  assert.equal(fetchCount, 1);
});

test("purchase CSV prefers Hartog values only when they match the current title", () => {
  const entries = deriveAcquisitionRequirements([
    { ...request, title: "Current title" },
  ], {});
  const entry = entries[0];
  const isbnEstimate = {
    [entry._key]: {
      isbn: "0123456789",
      title: "Current title",
      estimatedPriceAUD: 12.5,
      confidence: 0.9,
      justification: "ISBN estimate",
      purchaseLinks: ["https://isbn.example/book"],
    },
  };
  const hartogEstimate: HarryHartogPriceEstimate = {
    queryTitle: "  current   title ",
    estimatedPriceAUD: 22.99,
    purchaseLinks: ["https://www.harryhartog.com.au/products/current"],
  };
  const csv = buildPurchaseListCsv(
    entries,
    true,
    true,
    isbnEstimate,
    { [entry._key]: hartogEstimate },
  );
  assert.ok(csv.includes("4,22.99,https://www.harryhartog.com.au/products/current"));

  const staleCsv = buildPurchaseListCsv(entries, true, true, isbnEstimate, {
    [entry._key]: { ...hartogEstimate, queryTitle: "Previous title" },
  });
  assert.ok(staleCsv.includes("4,12.50,https://isbn.example/book"));
});

test("purchase price summary multiplies estimates by remaining quantities and reports partial coverage", () => {
  const other = { ...request, isbn: "123456789X", title: "Another title", qty: 2 };
  const third = { ...request, isbn: "9780306406157", title: "Unpriced title", qty: 1 };
  const entries = deriveAcquisitionRequirements(
    [{ ...request, qty: 3 }, other, third],
    {},
  );
  const firstKey = entries[0]._key;
  const secondKey = entries[1]._key;
  const summary = getPurchasePriceSummary(entries, {
    [firstKey]: {
      isbn: request.isbn,
      title: request.title,
      estimatedPriceAUD: 10,
      confidence: 0.8,
      justification: "ISBN estimate",
      purchaseLinks: [],
    },
    [secondKey]: {
      isbn: other.isbn,
      title: other.title,
      estimatedPriceAUD: 5,
      confidence: 0.8,
      justification: "ISBN estimate",
      purchaseLinks: [],
    },
  }, {
    [firstKey]: {
      queryTitle: request.title,
      estimatedPriceAUD: 12,
      purchaseLinks: [],
    },
  });

  assert.deepEqual(summary, {
    totalEstimatedPriceAUD: 46,
    pricedTitleCount: 2,
    totalTitleCount: 3,
    pricedCopyCount: 5,
    totalCopyCount: 6,
  });
});

test("purchase price summary returns null when no active entries have estimates", () => {
  const entries = deriveAcquisitionRequirements([request], {});
  assert.equal(getPurchasePriceSummary(entries), null);
  assert.equal(getPurchasePriceSummary([], {}), null);
});

test("title-only exports and three-copy purchase crops preserve remaining quantity", () => {
  const entries = deriveAcquisitionRequirements([{ title: "A title", qty: 3 }], {});
  assert.ok(buildPurchaseListCsv(entries).includes(",,A title,3"));
  const books = convertShoppingListToBooks(entries, {}, "https://api.example.test");
  assert.equal(books.length, 3);
  assert.equal(new Set(books.map((book) => book._uniqueId)).size, 3);
  assert.ok(
    books.every(
      (book) =>
        book.Title === "A title" &&
        !book.humeLibraryData &&
        book.CoverURL === undefined,
    ),
  );
});

test("supplier email draft includes remaining quantities and available purchase details", () => {
  const entries = [
    {
      _key: "first",
      title: "A & B / Caf\u00e9",
      author: "An Author",
      isbn: "9780306406157",
      missingQty: 2,
      reason: "missing",
    },
    {
      _key: "second",
      title: "Another Title",
      missingQty: 1,
      reason: "missing",
    },
    {
      _key: "collected",
      title: "Already Collected",
      missingQty: 0,
      reason: "complete",
    },
  ];
  const draft = buildSupplierEmailDraft(entries, {
    first: {
      isbn: "9780306406157",
      title: "A & B / Caf\u00e9",
      estimatedPriceAUD: 12.5,
      purchaseLinks: ["https://shop.example.test/item?a=1&b=2"],
      confidence: 0.9,
      justification: "Test estimate",
    },
  });

  assert.equal(draft.subject, "Purchase request - 2 titles, 3 copies");
  assert.match(draft.body, /A & B \/ Caf\u00e9/);
  assert.match(draft.body, /Author: An Author/);
  assert.match(draft.body, /ISBN: 9780306406157/);
  assert.match(draft.body, /Quantity: 2/);
  assert.match(draft.body, /Estimated unit price: \$12\.50/);
  assert.match(draft.body, /Estimated line total: \$25\.00/);
  assert.match(draft.body, /https:\/\/shop\.example\.test\/item\?a=1&b=2/);
  assert.match(draft.body, /Another Title/);
  assert.doesNotMatch(draft.body, /Already Collected/);

  const emailUrl = buildSupplierEmailUrl(draft);
  const parsedUrl = new URL(emailUrl);
  assert.equal(parsedUrl.protocol, "mailto:");
  assert.equal(parsedUrl.pathname, "");
  assert.equal(parsedUrl.searchParams.get("subject"), draft.subject);
  assert.equal(parsedUrl.searchParams.get("body"), draft.body);
});

test("shopping-list crop cover URLs use the saved ISBN and API URL, not metadata coverUrl", () => {
  const entries = deriveAcquisitionRequirements(
    [{ title: "A title", qty: 1 }],
    {},
  );
  const entry = entries[0];
  const metadata: BookMetadataResponse = {
    isbn: "9780306406157",
    title: "A title",
    subtitle: null,
    authors: ["An author"],
    publisher: null,
    publishedDate: null,
    description: null,
    pageCount: null,
    categories: [],
    language: null,
    coverUrl: "https://metadata.example.test/cover.jpg",
    previewLink: null,
    _source: "google_books",
  };

  const books = convertShoppingListToBooks(
    entries,
    { [entry._key]: metadata },
    "https://api.example.test/",
  );

  assert.equal(books[0].openLibraryData?.Item_isbn, metadata.isbn);
  assert.equal(
    books[0].CoverURL,
    "https://api.example.test/coverimages?isbn=9780306406157&size=medium",
  );
});

test("holdings save requires exact unique hydration, never extras or missing copies", () => {
  assert.doesNotThrow(() => validateSelectedHoldingsHydration(["1", "2"], [copy("2"), copy("1")]));
  assert.throws(() => validateSelectedHoldingsHydration(["1", "2"], [copy("1")]));
  assert.throws(() => validateSelectedHoldingsHydration(["1", "2"], [copy("1"), copy("1")]));
  assert.throws(() => validateSelectedHoldingsHydration(["1"], [copy("2")]));
});

test("visibility filters and selected-only presentation never change allocations or output", () => {
  const books = [copy("1"), copy("2"), copy("3")];
  const selected = createInitialHoldingSelections([request], books);
  const groups = groupHoldingItems(books);
  const hidden = filterGroupedHoldings(groups, {
    showAvailable: false, showOnLoan: true, showMissing: true, showLost: true, selectedLibraries: ["ALL"],
  });
  assert.equal(hidden.length, 0);
  assert.equal(Object.keys(selected).length, 3);
  const selectedView = withFilteredHoldingCopies(groups[0], [groups[0].allCopies[0]]);
  assert.equal(selectedView.filteredCopies.length, 1);
  assert.equal(groups[0].allCopies.length, 3);
  assert.equal(deriveAcquisitionRequirements([request], selected)[0].missingQty, 1);
});

test("overlapping title candidates count a physical copy once in branch totals", () => {
  const other = { ...request, isbn: "123456789X" };
  const options = extractLibraryOptions(groupHoldingItems([copy("1"), copy("1", "AVAILABLE", other)]));
  assert.equal(options[0].copyCount, 1);
  assert.equal(options[0].titleCount, 2);
});

test("chunked API mapping preserves request provenance and allocation deduplicates cross-chunk barcodes", async (context) => {
  const entries = Array.from({ length: 501 }, (_, index) => ({
    isbn: String(1000000000000 + index), title: `Title ${index}`, qty: 1,
  }));
  const batches: number[] = [];
  context.mock.method(console, "log", () => {});
  context.mock.method(globalThis, "fetch", async (_url: string, options: RequestInit) => {
    const body = JSON.parse(String(options.body));
    batches.push(body.entries.length);
    return new Response(JSON.stringify({ availableItems: { items: [{
      item_barcode: "SAME-COPY", item_status: "AVAILABLE", catalog_title: body.entries[0].title,
      input: body.entries[0], matchType: "isbn",
    }] } }), { status: 200, headers: { "Content-Type": "application/json" } });
  });
  const result = await fetchAcquisitionsSearch("https://mock.invalid/api", entries);
  assert.deepEqual(batches, [500, 1]);
  assert.equal(result.allItems[0].input.qty, 1);
  assert.equal(result.allItems[0]._uniqueId, result.allItems[1]._uniqueId);
  const selected = createInitialHoldingSelections(entries, result.allItems);
  assert.equal(Object.keys(selected).length, 1);
  assert.equal(deriveAcquisitionRequirements(entries, selected).filter((entry) => entry.missingQty > 0).length, 500);
});