/**
 * API client for the crop-transfer endpoint.
 * Supports bulk move/copy of crops between gardens server-side.
 */

export interface CropTransferRequest {
  crop_ids: string[];
  target_garden_id: string;
  operation: "move" | "copy";
}

export interface CropTransferCropResult {
  source_crop_id: string;
  /** Present on move responses */
  source_garden_id?: string;
  /** Present on move responses */
  target_garden_id?: string;
  /** Present on copy responses */
  new_crop_id?: string;
  /** Present on copy responses */
  books_copied?: number;
}

export interface CropTransferResponse {
  success: boolean;
  operation: "move" | "copy";
  target_garden_id: string;
  crops_processed: number;
  crops_not_found: string[];
  crops: CropTransferCropResult[];
  gardens_touched: string[];
  server_time: string;
}

/**
 * Transfers (moves or copies) crops to a target garden via the server-side endpoint.
 * This is used when the target garden is online-only and not synced locally.
 */
export const transferCropsRemote = async (
  serverlessUrl: string,
  request: CropTransferRequest,
): Promise<CropTransferResponse> => {
  const url = `${serverlessUrl}/crop-transfer`;

  console.log(
    `[CropTransfer] ${request.operation} ${request.crop_ids.length} crop(s) to garden ${request.target_garden_id}`,
  );

  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(
      `HTTP ${response.status}: ${response.statusText} — ${errorBody}`,
    );
  }

  const data = await response.json();

  if (data && !data.success) {
    throw new Error(data.error || "Crop transfer failed");
  }

  console.log(
    `[CropTransfer] Success: ${data.crops_processed} crop(s) ${data.operation}d`,
  );

  return data as CropTransferResponse;
};
