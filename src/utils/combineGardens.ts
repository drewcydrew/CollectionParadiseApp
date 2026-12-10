import { Garden } from "../types/types";
import { GardenRecord } from "../api/gardens";

/**
 * Represents a garden from any source — local, database-only, or both.
 */
export type CombinedGarden = {
  id: string;
  name: string;
  source: "local" | "database" | "both";
};

/**
 * Merges local Garden objects with remote GardenRecord objects into
 * a unified CombinedGarden list, deduplicating by garden ID.
 *
 * - Gardens present locally only → source: "local"
 * - Gardens present in the database only → source: "database"
 * - Gardens present in both → source: "both" (prefers remote name if available)
 *
 * Result is sorted alphabetically by name.
 */
export const combineGardens = (
  localGardens: Garden[],
  remoteGardens: GardenRecord[],
): CombinedGarden[] => {
  const gardenMap = new Map<string, CombinedGarden>();

  // Add local gardens
  for (const garden of localGardens) {
    gardenMap.set(garden.id, {
      id: garden.id,
      name: garden.name,
      source: "local",
    });
  }

  // Merge with remote gardens
  for (const dbGarden of remoteGardens) {
    const existing = gardenMap.get(dbGarden.garden_id);
    if (existing) {
      gardenMap.set(dbGarden.garden_id, {
        ...existing,
        name: dbGarden.name || existing.name,
        source: "both",
      });
    } else {
      gardenMap.set(dbGarden.garden_id, {
        id: dbGarden.garden_id,
        name: dbGarden.name || dbGarden.garden_id,
        source: "database",
      });
    }
  }

  return Array.from(gardenMap.values()).sort((a, b) =>
    a.name.localeCompare(b.name),
  );
};
