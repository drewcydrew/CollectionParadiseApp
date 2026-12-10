import { SocialTileTemplate, SocialTileTemplateSettings } from '../SocialTileScreen/utils/textTileUtils';
import { handleApiError } from './utils';

const TILE_TEMPLATES_ENDPOINT = 'tile-templates';

// ---------------------------------------------------------------------------
// Response interfaces
// ---------------------------------------------------------------------------

export interface TileTemplateRecord {
  tile_id: string;
  garden_id: string;
  name: string;
  settings: string; // JSON string
  created_date: string | null;
  edited_date: string | null;
  deleted: boolean;
}

export interface TileTemplateWriteResponse {
  success: boolean;
  message: string;
  operation?: 'insert' | 'update';
  data?: TileTemplateRecord;
  error?: string;
}

export interface TileTemplateBatchWriteResponse {
  success: boolean;
  uploaded: number;
  failed: number;
  errors: string[];
}

// ---------------------------------------------------------------------------
// Mapping helpers
// ---------------------------------------------------------------------------

/**
 * Maps a SocialTileTemplate to the database record format expected by the POST endpoint.
 */
export const mapSocialTileTemplateToRecord = (
  template: SocialTileTemplate,
  gardenId: string,
): object => ({
  tile_id: template.id,
  garden_id: gardenId,
  name: template.name,
  settings: JSON.stringify(template.settings),
  created_date: template.createdAt,
  edited_date: template.editedAt ?? template.createdAt ?? new Date().toISOString(),
  deleted: template.deleted ?? false,
});

/**
 * Maps a database TileTemplateRecord back to the local SocialTileTemplate format.
 */
export const mapRecordToSocialTileTemplate = (
  record: TileTemplateRecord,
): SocialTileTemplate => {
  let settings: SocialTileTemplateSettings;
  try {
    settings = JSON.parse(record.settings);
  } catch {
    throw new Error(`Failed to parse settings for template "${record.name}"`);
  }
  return {
    id: record.tile_id,
    name: record.name,
    createdAt: record.created_date ?? new Date().toISOString(),
    editedAt: record.edited_date || undefined,
    deleted: record.deleted || undefined,
    settings,
  };
};

// ---------------------------------------------------------------------------
// API functions
// ---------------------------------------------------------------------------

/**
 * Fetches all tile templates for a given garden from the database.
 * @param serverlessUrl - The serverless URL from settings context
 * @param gardenId - The garden ID to fetch templates for
 * @param includeDeleted - Whether to include soft-deleted records
 * @returns Array of TileTemplateRecord rows
 */
export const fetchTileTemplatesFromDatabase = async (
  serverlessUrl: string,
  gardenId: string,
  includeDeleted = false,
  since?: string,
): Promise<TileTemplateRecord[]> => {
  const params = new URLSearchParams({ garden: gardenId });
  if (includeDeleted) params.set('includeDeleted', 'true');
  if (since) params.set('since', since);
  const url = `${serverlessUrl}/${TILE_TEMPLATES_ENDPOINT}?${params.toString()}`;

  console.log(`[TileTemplateData API] Fetching templates for garden: ${gardenId}`);

  const response = await fetch(url, {
    method: 'GET',
    headers: { 'Content-Type': 'application/json' },
  });

  await handleApiError(response);

  const data: TileTemplateRecord[] = await response.json();
  console.log(`[TileTemplateData API] Fetched ${data.length} template(s)`);
  return data;
};

/**
 * Upserts a single tile template to the database.
 * @param serverlessUrl - The serverless URL from settings context
 * @param template - The SocialTileTemplate to upsert
 * @param gardenId - The garden ID to associate the template with
 * @returns The write response
 */
export const upsertTileTemplateToDatabase = async (
  serverlessUrl: string,
  template: SocialTileTemplate,
  gardenId: string,
): Promise<TileTemplateWriteResponse> => {
  const url = `${serverlessUrl}/${TILE_TEMPLATES_ENDPOINT}`;
  const payload = mapSocialTileTemplateToRecord(template, gardenId);

  console.log(`[TileTemplateData API] Upserting template: ${template.name} (${template.id})`);

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  await handleApiError(response);

  return response.json();
};

/**
 * Uploads all provided tile templates to the database in individual upserts.
 * Returns a summary of how many succeeded or failed.
 * @param serverlessUrl - The serverless URL from settings context
 * @param templates - Array of SocialTileTemplate objects to upload
 * @param gardenId - The garden ID to associate all templates with
 * @returns Batch write response with success/failure counts
 */
export const upsertTileTemplatesBatchToDatabase = async (
  serverlessUrl: string,
  templates: SocialTileTemplate[],
  gardenId: string,
): Promise<TileTemplateBatchWriteResponse> => {
  console.log(
    `[TileTemplateData API] Uploading ${templates.length} template(s) for garden: ${gardenId}`,
  );

  const result: TileTemplateBatchWriteResponse = {
    success: false,
    uploaded: 0,
    failed: 0,
    errors: [],
  };

  for (const template of templates) {
    try {
      await upsertTileTemplateToDatabase(serverlessUrl, template, gardenId);
      result.uploaded++;
    } catch (err: any) {
      result.failed++;
      result.errors.push(`${template.name}: ${err?.message ?? 'Unknown error'}`);
      console.warn(
        `[TileTemplateData API] Failed to upload template "${template.name}":`,
        err,
      );
    }
  }

  result.success = result.failed === 0;
  console.log(
    `[TileTemplateData API] Batch upload complete — uploaded: ${result.uploaded}, failed: ${result.failed}`,
  );
  return result;
};
