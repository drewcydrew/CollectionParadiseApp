import { handleApiError } from "./utils";

export type ExclusionDuration = "week" | "month" | "year" | "permanent";

export interface ExclusionListRow {
  id: number;
  barcode: string;
  expires_at: string | null;
  expired?: boolean;
}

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
