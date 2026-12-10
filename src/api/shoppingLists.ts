/**
 * shoppingLists.ts
 *
 * Client for the /shopping-lists endpoint.
 *
 * Endpoints used:
 *   GET  /shopping-lists            → summary: [{ name, count }]
 *   GET  /shopping-lists/list/:name → rows:    [{ id, name, isbn, author?, title? }]
 */

import { AcquisitionSearchEntry } from './acquisitionsSearch';
import { parseAcquisitionQuantity } from '../AcquisitionScreen/quotaUtils';

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

export interface ShoppingListSummaryRow {
  name: string;
  count: number;
}

export interface ShoppingListRow {
  id: string;
  name: string;
  isbn: string;
  author?: string;
  title?: string;
  qty?: number | string | null;
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

async function handleApiError(response: Response): Promise<void> {
  if (!response.ok) {
    let detail = "";
    try {
      const body = await response.clone().json();
      detail = body?.error ?? body?.detail ?? "";
    } catch {
      // ignore parse errors
    }
    throw new Error(
      detail
        ? `Server error ${response.status}: ${detail}`
        : `Server error ${response.status}`,
    );
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Public API
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Fetch the list of shopping-list names and their ISBN counts.
 * Corresponds to GET /api/shopping-lists
 */
export async function fetchShoppingListsSummary(
  serverlessUrl: string,
): Promise<ShoppingListSummaryRow[]> {
  const url = `${serverlessUrl}/shopping-lists`;
  console.log(`[shoppingLists] GET ${url}`);
  const response = await fetch(url);
  await handleApiError(response);
  const data = await response.json();
  if (data?.error) throw new Error(data.error);
  const rows = (data.rows ?? []) as ShoppingListSummaryRow[];
  console.log(`[shoppingLists] summary ← ${rows.length} list(s)`);
  return rows;
}

/**
 * Fetch all ISBNs for a named shopping list.
 * Corresponds to GET /api/shopping-lists/list/:name
 * Returns a plain string[] of ISBNs in server order.
 */
export async function fetchShoppingListByName(
  serverlessUrl: string,
  name: string,
): Promise<string[]> {
  const url = `${serverlessUrl}/shopping-lists/list/${encodeURIComponent(name)}`;
  console.log(`[shoppingLists] GET ${url}`);
  const response = await fetch(url);
  await handleApiError(response);
  const data = await response.json();
  if (data?.error) throw new Error(data.error);
  const isbns = ((data.rows ?? []) as ShoppingListRow[]).map((r) => r.isbn);
  console.log(`[shoppingLists] list("${name}") ← ${isbns.length} ISBN(s)`);
  return isbns;
}

/**
 * Fetch all rows (isbn + author/title, when present) for a named shopping
 * list, mapped to acquisitions-search entries.
 * Corresponds to GET /api/shopping-lists/list/:name
 */
export async function fetchShoppingListEntriesByName(
  serverlessUrl: string,
  name: string,
): Promise<AcquisitionSearchEntry[]> {
  const url = `${serverlessUrl}/shopping-lists/list/${encodeURIComponent(name)}`;
  console.log(`[shoppingLists] GET ${url}`);
  const response = await fetch(url);
  await handleApiError(response);
  const data = await response.json();
  if (data?.error) throw new Error(data.error);
  const entries = ((data.rows ?? []) as ShoppingListRow[]).map(
    (r): AcquisitionSearchEntry => {
      const parsedQty = parseAcquisitionQuantity(r.qty) ?? 1;
      return {
        isbn: r.isbn || undefined,
        author: r.author || undefined,
        title: r.title || undefined,
        qty: parsedQty,
      };
    },
  );
  console.log(`[shoppingLists] entries("${name}") ← ${entries.length} row(s)`);
  return entries;
}
