import type {
  AcquisitionResultBook,
  AcquisitionSearchEntry,
  AcquisitionMissingEntry,
} from "../api/acquisitionsSearch";

export type HoldingSelections = Record<string, string>;

export interface AcquisitionRequirement extends AcquisitionMissingEntry {
  desiredQty: number;
  foundQty: number;
  missingQty: number;
}

const normalizePart = (value?: string): string =>
  (value ?? "").trim().toLowerCase().replace(/\s+/g, " ");

export const parseAcquisitionQuantity = (value: unknown): number | null => {
  if (value === undefined || value === null || value === "") return 1;
  if (typeof value !== "number" && typeof value !== "string") return null;
  const text = String(value).trim();
  if (!text) return 1;
  if (!/^\d+$/.test(text)) return null;
  const quantity = Number(text);
  return Number.isSafeInteger(quantity) && quantity > 0 ? quantity : null;
};

export const getAcquisitionEntryKey = (entry: AcquisitionSearchEntry): string => {
  const isbn = (entry.isbn ?? "").replace(/[\s-]/g, "").toUpperCase();
  if (/^(?:\d{9}[\dX]|\d{13})$/.test(isbn)) return `isbn:${isbn}`;
  if (entry.title?.trim()) {
    return `input:${normalizePart(entry.title)}|${normalizePart(entry.author)}`;
  }
  return `isbn:${normalizePart(entry.isbn)}`;
};

export const normalizeAcquisitionEntries = (
  entries: AcquisitionSearchEntry[],
): AcquisitionSearchEntry[] => {
  const merged = new Map<string, AcquisitionSearchEntry>();
  for (const entry of entries) {
    if (!entry.isbn?.trim() && !entry.title?.trim()) continue;
    const qty = parseAcquisitionQuantity(entry.qty);
    if (qty === null) throw new Error("Quantities must be positive whole numbers.");
    const key = getAcquisitionEntryKey(entry);
    const existing = merged.get(key);
    const total = (existing?.qty ?? 0) + qty;
    if (!Number.isSafeInteger(total)) throw new Error("The combined quantity is too large.");
    merged.set(key, {
      isbn: existing?.isbn || entry.isbn?.trim() || undefined,
      author: existing?.author || entry.author?.trim() || undefined,
      title: existing?.title || entry.title?.trim() || undefined,
      qty: total,
    });
  }
  return [...merged.values()];
};

export const getHoldingCopyId = (book: AcquisitionResultBook): string =>
  book.humeLibraryData?.item_barcode?.trim() ?? "";

export const getHoldingSelectionEligibility = (
  book: AcquisitionResultBook,
): "available" | "onLoan" | null => {
  if (!getHoldingCopyId(book)) return null;
  return "available";
};

export const getHoldingSelectionReason = (
  book: AcquisitionResultBook,
  request: AcquisitionSearchEntry | undefined,
  selected: HoldingSelections,
  requestKey = request ? getAcquisitionEntryKey(request) : undefined,
  allowExceedingRequestedQuantity = false,
): string | null => {
  const id = getHoldingCopyId(book);
  if (!id) {
    return "This copy has no barcode, so it cannot be included.";
  }

  if (selected[id] && selected[id] !== requestKey) {
    return "This copy is already assigned to a different request.";
  }

  if (requestKey && request && !allowExceedingRequestedQuantity) {
    const selectedCount = Object.values(selected).filter(
      (owner) => owner === requestKey,
    ).length;
    const limit = request.qty ?? 1;
    if (selectedCount >= limit) {
      const unit = limit === 1 ? "copy" : "copies";
      return `This request already has ${limit} selected ${unit}, so no more are needed.`;
    }
  }

  return null;
};

export const getCanonicalHoldingBooks = (
  books: AcquisitionResultBook[],
): Map<string, AcquisitionResultBook> => {
  const copies = new Map<string, AcquisitionResultBook>();
  for (const book of books) {
    const id = getHoldingCopyId(book);
    if (!id) continue;
    const existing = copies.get(id);
    if (!existing || !existing.humeLibraryData?.item_status) {
      copies.set(id, book);
    }
  }
  return copies;
};

export const createInitialHoldingSelections = (
  entries: AcquisitionSearchEntry[],
  books: AcquisitionResultBook[],
): HoldingSelections => {
  const selected: HoldingSelections = {};
  const canonical = getCanonicalHoldingBooks(books);
  for (const entry of entries) {
    const key = getAcquisitionEntryKey(entry);
    const candidates = books
      .filter((book) => getAcquisitionEntryKey(book.input) === key)
      .sort((first, second) =>
        (first.humeLibraryData?.item_library_code ?? "").localeCompare(
          second.humeLibraryData?.item_library_code ?? "",
        ) || getHoldingCopyId(first).localeCompare(getHoldingCopyId(second)),
      );
    let count = 0;
    for (const book of candidates) {
      const id = getHoldingCopyId(book);
      if (count >= (entry.qty ?? 1)) break;
      if (selected[id] || !canonical.has(id) ||
        getHoldingSelectionEligibility(canonical.get(id)!) !== "available") continue;
      selected[id] = key;
      count += 1;
    }
  }
  return selected;
};

export const toggleHoldingSelection = (
  selected: HoldingSelections,
  entry: AcquisitionSearchEntry,
  book: AcquisitionResultBook,
  allowExceedingRequestedQuantity = false,
): HoldingSelections => {
  const id = getHoldingCopyId(book);
  const key = getAcquisitionEntryKey(entry);
  if (!id || getAcquisitionEntryKey(book.input) !== key) return selected;
  if (selected[id] === key) {
    const next = { ...selected };
    delete next[id];
    return next;
  }
  if (selected[id] || !getHoldingSelectionEligibility(book)) return selected;
  if (
    !allowExceedingRequestedQuantity &&
    Object.values(selected).filter((owner) => owner === key).length >=
      (entry.qty ?? 1)
  ) {
    return selected;
  }
  return { ...selected, [id]: key };
};

export const toggleAllVisibleHoldingSelections = (
  selected: HoldingSelections,
  entries: AcquisitionSearchEntry[],
  books: AcquisitionResultBook[],
  allowExceedingRequestedQuantity = false,
): HoldingSelections => {
  const visibleAccounts = new Map<string, { entry: AcquisitionSearchEntry; book: AcquisitionResultBook }>();
  for (const entry of entries) {
    const key = getAcquisitionEntryKey(entry);
    for (const book of books) {
      if (getAcquisitionEntryKey(book.input) !== key) continue;
      const id = getHoldingCopyId(book);
      if (!id) continue;
      if (visibleAccounts.has(id)) continue;
      visibleAccounts.set(id, { entry, book });
    }
  }

  const visibleSelectedIds = new Set<string>();
  const canSelectMore: Array<{ entry: AcquisitionSearchEntry; book: AcquisitionResultBook }> = [];

  for (const [id, { entry, book }] of visibleAccounts) {
    const key = getAcquisitionEntryKey(entry);
    if (selected[id] === key) {
      visibleSelectedIds.add(id);
      continue;
    }
    if (
      getHoldingSelectionReason(
        book,
        entry,
        selected,
        key,
        allowExceedingRequestedQuantity,
      ) === null
    ) {
      canSelectMore.push({ entry, book });
    }
  }

  if (visibleSelectedIds.size > 0) {
    const next = { ...selected };
    for (const id of visibleSelectedIds) {
      delete next[id];
    }
    return next;
  }

  if (canSelectMore.length > 0) {
    const next = { ...selected };
    for (const { entry, book } of canSelectMore) {
      const key = getAcquisitionEntryKey(entry);
      const id = getHoldingCopyId(book);
      if (!id || next[id] === key) continue;
      if (!allowExceedingRequestedQuantity) {
        const remaining =
          (entry.qty ?? 1) -
          Object.values(next).filter((owner) => owner === key).length;
        if (remaining <= 0) continue;
      }
      if (
        getHoldingSelectionReason(
          book,
          entry,
          next,
          key,
          allowExceedingRequestedQuantity,
        ) !== null
      ) {
        continue;
      }
      next[id] = key;
    }
    return next;
  }

  return selected;
};

export const forceSelectAllHoldingSelections = (
  selected: HoldingSelections,
  entries: AcquisitionSearchEntry[],
  books: AcquisitionResultBook[],
): HoldingSelections => {
  const next = { ...selected };
  const booksByEntryKey = new Map<string, AcquisitionResultBook[]>();
  for (const book of books) {
    const key = getAcquisitionEntryKey(book.input);
    const matchingBooks = booksByEntryKey.get(key) ?? [];
    matchingBooks.push(book);
    booksByEntryKey.set(key, matchingBooks);
  }

  for (const entry of entries) {
    const key = getAcquisitionEntryKey(entry);
    for (const book of booksByEntryKey.get(key) ?? []) {
      const id = getHoldingCopyId(book);
      if (id && !next[id]) next[id] = key;
    }
  }
  return next;
};

export const countSelectedForRequest = (
  selected: HoldingSelections,
  key: string,
): number => Object.values(selected).filter((owner) => owner === key).length;

/** Sets a request's desired quantity, never below 1 or the copies already collected for it. */
export const setAcquisitionRequestQuantity = (
  entries: AcquisitionSearchEntry[],
  key: string,
  qty: number,
  selected: HoldingSelections,
): AcquisitionSearchEntry[] => {
  const floor = Math.max(1, countSelectedForRequest(selected, key));
  const nextQty = Math.max(floor, Math.floor(qty));
  return entries.map((entry) =>
    getAcquisitionEntryKey(entry) === key ? { ...entry, qty: nextQty } : entry,
  );
};

export const removeAcquisitionRequest = (
  entries: AcquisitionSearchEntry[],
  selected: HoldingSelections,
  key: string,
): { entries: AcquisitionSearchEntry[]; selected: HoldingSelections } => {
  const nextSelected: HoldingSelections = {};
  for (const [id, owner] of Object.entries(selected)) {
    if (owner !== key) nextSelected[id] = owner;
  }
  return {
    entries: entries.filter((entry) => getAcquisitionEntryKey(entry) !== key),
    selected: nextSelected,
  };
};

export const deriveAcquisitionRequirements = (
  entries: AcquisitionSearchEntry[],
  selected: HoldingSelections,
): AcquisitionRequirement[] => entries.map((entry) => {
  const key = getAcquisitionEntryKey(entry);
  const desiredQty = entry.qty ?? 1;
  const foundQty = Object.values(selected).filter((owner) => owner === key).length;
  return {
    ...entry,
    _key: key,
    desiredQty,
    foundQty,
    missingQty: Math.max(0, desiredQty - foundQty),
    reason: `${foundQty} of ${desiredQty} copies selected from holdings`,
  };
});

export const evaluateAcquisitionQuotas = (
  entries: AcquisitionSearchEntry[],
  books: AcquisitionResultBook[],
): AcquisitionMissingEntry[] => {
  const normalized = normalizeAcquisitionEntries(entries);
  return deriveAcquisitionRequirements(
    normalized, createInitialHoldingSelections(normalized, books),
  ).filter((entry) => entry.missingQty > 0);
};
