import { handleApiError } from "./utils";

export type ExclusionDuration = "week" | "month" | "year" | "permanent";

export interface ExclusionListRow {
  id: number;
  barcode: string;
  expires_at: string | null;
  expired?: boolean;
  catalog_title?: string | null;
  catalog_author?: string | null;
  item_library_code?: string | null;
}

export const EXCLUSION_DURATION_OPTIONS: {
  value: ExclusionDuration;
  label: string;
}[] = [
  { value: "week", label: "1 week" },
  { value: "month", label: "1 month" },
  { value: "year", label: "1 year" },
  { value: "permanent", label: "Permanently" },
];

export type AddToExclusionListResult =
  | { status: "added"; row: ExclusionListRow }
  | { status: "exists"; row: ExclusionListRow };

export async function fetchExclusionList(
  serverlessUrl: string,
): Promise<ExclusionListRow[]> {
  const response = await fetch(`${serverlessUrl}/exclusion-list`);
  await handleApiError(response);
  const data = await response.json();
  return data.rows ?? [];
}

// The server does not reject duplicate barcodes, so check the list first.
// Expired entries are ignored so the title can be excluded again.
export async function addToExclusionList(
  serverlessUrl: string,
  barcode: string,
  duration: ExclusionDuration,
): Promise<AddToExclusionListResult> {
  const trimmed = barcode.trim();
  const existing = (await fetchExclusionList(serverlessUrl)).find(
    (row) => row.barcode.trim() === trimmed && !row.expired,
  );
  if (existing) {
    return { status: "exists", row: existing };
  }

  const response = await fetch(`${serverlessUrl}/exclusion-list`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ barcode: trimmed, duration }),
  });
  await handleApiError(response);
  const data = await response.json();
  return { status: "added", row: data.row };
}

export async function removeFromExclusionList(
  serverlessUrl: string,
  id: number,
): Promise<void> {
  const response = await fetch(
    `${serverlessUrl}/exclusion-list/${encodeURIComponent(id)}`,
    { method: "DELETE" },
  );
  await handleApiError(response);
}

// The server requires the barcode on every update, so resend the row's own.
// Setting a duration restarts the expiry from now, which also revives an
// expired entry.
export async function updateExclusionDuration(
  serverlessUrl: string,
  row: Pick<ExclusionListRow, "id" | "barcode">,
  duration: ExclusionDuration,
): Promise<ExclusionListRow> {
  const response = await fetch(
    `${serverlessUrl}/exclusion-list/${encodeURIComponent(row.id)}`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ barcode: row.barcode, duration }),
    },
  );
  await handleApiError(response);
  const data = await response.json();
  return data.row;
}
