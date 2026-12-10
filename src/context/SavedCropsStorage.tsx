import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import { Crop, Garden, Book, SavedCultivation } from "../types/types";
import {
  normaliseHealthReasons,
} from "../types/healthReason";
import { CropIndexEntry } from "./garden/GardenTypes";
import {
  ACQUISITIONS_CROP_TYPE,
  isLegacyShopCropType,
  normalizeCropType,
} from "../utils/cropType";

// Conditionally import SQLite only on native platforms
let SQLite: any = null;
if (Platform.OS !== "web") {
  SQLite = require("expo-sqlite");
}

const STORAGE_KEY_PREFIX = "library-lookup-crops-";
const DOCUMENT_ID_STORAGE_KEY = "library-lookup-active-document";
const GARDENS_STORAGE_KEY = "library-lookup-gardens-dev";
const CHUNK_SIZE = 512 * 1024; // 512KB chunks for web
const WEB_IMAGE_URI_MAX_LENGTH = 100000; // Prevent large data/blob URIs from overflowing storage
const isWeb = Platform.OS === "web";

export class SavedCropsSQLiteStorage {
  private static db: any = null;
  private static operationQueue: Promise<any> = Promise.resolve();
  private static isInitializing = false;
  private static isInitialized = false;

  // Web-specific operation queue to prevent race conditions
  private static webOperationQueue: Promise<any> = Promise.resolve();
  private static isWebSaving = false; // Track if a web save operation is currently active
  private static webDb: any = null;
  /** In-flight IDB open promise — shared so concurrent callers don't open multiple connections. */
  private static _webDbPromise: Promise<any> | null = null;

  // Queue SQLite operations to prevent database locks
  private static async queueOperation<T>(
    operation: () => Promise<T>,
  ): Promise<T> {
    this.operationQueue = this.operationQueue.then(async () => {
      try {
        const result = await operation();
        return result;
      } catch (error) {
        console.error(
          `[SavedCropsStorage.queueOperation] Operation failed:`,
          error,
        );
        throw error;
      }
    });
    return this.operationQueue;
  }

  // Queue web operations to prevent race conditions with AsyncStorage
  private static async queueWebOperation<T>(
    operation: () => Promise<T>,
  ): Promise<T> {
    this.webOperationQueue = this.webOperationQueue.then(async () => {
      try {
        this.isWebSaving = true;
        const result = await operation();
        return result;
      } catch (error) {
        console.error(
          `[SavedCropsStorage.queueWebOperation] Web operation failed:`,
          error,
        );
        throw error;
      } finally {
        this.isWebSaving = false;
      }
    });
    return this.webOperationQueue;
  }

  /**
   * Open (or return the cached) IndexedDB database for web.
   * Schema:
   *   crops    – keyPath: 'id',                  index: 'gardenId'
   *   books    – keyPath: ['cropId', 'barcode'],  index: 'cropId'
   *   gardens  – keyPath: 'id'
   *   metadata – keyPath: 'key'
   *
   * On first open, clears any leftover AsyncStorage (localStorage) data so
   * the old chunked-JSON approach no longer wastes storage space.
   */
  private static async getWebDB(): Promise<any> {
    if (this.webDb) return this.webDb;

    // Deduplicate concurrent open calls — all callers share the same in-flight promise.
    if (!this._webDbPromise) {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const { openDB: idbOpen } = require("idb") as { openDB: Function };
      this._webDbPromise = idbOpen("library-lookup-db", 3, {
        upgrade(db: any, oldVersion: number) {
          if (oldVersion < 1) {
            if (!db.objectStoreNames.contains("crops")) {
              const cropStore = db.createObjectStore("crops", {
                keyPath: "id",
              });
              cropStore.createIndex("gardenId", "gardenId");
            }
            if (!db.objectStoreNames.contains("books")) {
              const bookStore = db.createObjectStore("books", {
                keyPath: ["cropId", "barcode"],
              });
              bookStore.createIndex("cropId", "cropId");
            }
            if (!db.objectStoreNames.contains("gardens")) {
              db.createObjectStore("gardens", { keyPath: "id" });
            }
            if (!db.objectStoreNames.contains("metadata")) {
              db.createObjectStore("metadata", { keyPath: "key" });
            }
          }
          if (oldVersion < 2) {
            if (!db.objectStoreNames.contains("cultivations")) {
              const cultivationStore = db.createObjectStore("cultivations", {
                keyPath: "id",
              });
              cultivationStore.createIndex("gardenId", "gardenId");
            }
          }
          if (oldVersion < 3) {
            if (!db.objectStoreNames.contains("tileTemplates")) {
              const tileTemplateStore = db.createObjectStore("tileTemplates", {
                keyPath: "id",
              });
              tileTemplateStore.createIndex("gardenId", "gardenId");
            }
          }
        },
      }).then(
        async (db: any) => {
          // One-time cleanup of old AsyncStorage (localStorage) data
          try {
            const migrated = await AsyncStorage.getItem(
              "library-lookup-idb-migrated",
            );
            if (!migrated) {
              const keys = await AsyncStorage.getAllKeys();
              const toRemove = keys.filter(
                (k) =>
                  k.startsWith(STORAGE_KEY_PREFIX) ||
                  k === DOCUMENT_ID_STORAGE_KEY ||
                  k === GARDENS_STORAGE_KEY,
              );
              if (toRemove.length > 0) {
                await AsyncStorage.multiRemove(toRemove);
              }
              await AsyncStorage.setItem("library-lookup-idb-migrated", "true");
              console.log(
                `[SavedCropsStorage.getWebDB] Cleared ${toRemove.length} legacy AsyncStorage keys`,
              );
            }
          } catch (_) {
            // Non-fatal — legacy data remains but won't interfere
          }
          SavedCropsSQLiteStorage.webDb = db;
          return db;
        },
        (err: any) => {
          // Allow retry on next call if IDB fails to open (e.g. storage quota exceeded).
          SavedCropsSQLiteStorage._webDbPromise = null;
          throw err;
        },
      );
    }
    return this._webDbPromise;
  }

  /**
   * Serialise a Crop into a flat IndexedDB record for the 'crops' store.
   * searchParams is stored as a plain object (no JSON.stringify needed).
   */
  private static serializeCropForIDB(crop: Crop, gardenId: string): any {
    const sanitized = this.sanitizeCropForWebStorage(crop);
    return {
      id: crop.id,
      gardenId,
      name: crop.name,
      type: normalizeCropType(crop.type),
      dateCreated: crop.dateCreated || new Date().toISOString(),
      lastEdited: crop.lastEdited || new Date().toISOString(),
      localImageUri: sanitized.localImageUri || null,
      remoteImageUrl: crop.remoteImageUrl || null,
      imageNeedsUpload: sanitized.imageNeedsUpload || false,
      notes: crop.notes || null,
      notifiedTarget: crop.notifiedTarget ?? null,
      isDirty: crop.isDirty || false,
      isLocalOnly: crop.isLocalOnly || false,
      isDeleted: crop.isDeleted || false,
      searchParams: crop.searchParams || null,
      cultivation: crop.cultivation ?? null,
      lastSyncedAt: crop.lastSyncedAt || null,
      tileTemplate: crop.tileTemplate ?? null,
      createdBy: crop.createdBy || null,
      createdByName: crop.createdByName || null,
    };
  }

  /**
   * Serialise a Book into a flat IndexedDB record for the 'books' store.
   * The compound keyPath ['cropId', 'barcode'] is supplied as top-level fields.
   * All other fields match serializeBookData() so deserializeBookData() can
   * reconstruct the Book without any extra work.
   */
  private static serializeBookForIDB(book: Book, cropId: string): any {
    const s = this.serializeBookData(book);
    return {
      cropId,
      barcode: s.item_barcode, // compound keyPath – 2nd field
      ...s,
    };
  }

  /**
   * Reconstruct a Crop (without books) from an IndexedDB crops-store record.
   */
  private static deserializeCropFromIDB(row: any, books: Book[]): Crop {
    return {
      id: row.id,
      name: row.name,
      books,
      dateCreated: row.dateCreated || new Date().toISOString(),
      type: normalizeCropType(row.type),
      localImageUri: row.localImageUri || undefined,
      remoteImageUrl: row.remoteImageUrl || undefined,
      imageNeedsUpload: Boolean(row.imageNeedsUpload),
      notes: row.notes || undefined,
      notifiedTarget: row.notifiedTarget ?? undefined,
      isDirty: Boolean(row.isDirty),
      isLocalOnly: Boolean(row.isLocalOnly),
      isDeleted: Boolean(row.isDeleted),
      lastEdited: row.lastEdited || undefined,
      searchParams: row.searchParams || undefined,
      cultivation: row.cultivation ?? undefined,
      lastSyncedAt: row.lastSyncedAt || undefined,
      tileTemplate: row.tileTemplate ?? undefined,
      createdBy: row.createdBy || undefined,
      createdByName: row.createdByName || undefined,
    };
  }

  /** Parse a stored cultivation JSON string; returns undefined if absent or corrupt. */
  private static deserializeCultivation(
    raw: string | null | undefined,
  ): Crop["cultivation"] {
    if (!raw) return undefined;
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : undefined;
    } catch {
      return undefined;
    }
  }

  /**
   * Check the current schema version from app_metadata table
   * Returns 1 for old schema, 2 for new schema
   */
  private static async checkSchemaVersion(): Promise<number> {
    try {
      // First check if app_metadata table exists
      const tables = await this.db.getAllAsync(
        "SELECT name FROM sqlite_master WHERE type='table' AND name='app_metadata'",
      );

      if (tables.length === 0) {
        // No app_metadata table = old schema (version 1)
        return 1;
      }

      // Check if schema_version key exists
      const result = await this.db.getFirstAsync(
        "SELECT value FROM app_metadata WHERE key = 'schema_version'",
      );

      return result?.value ? parseInt(result.value, 10) : 1;
    } catch (error) {
      console.log(
        "[SavedCropsStorage] Error checking schema version, assuming v1:",
        error,
      );
      return 1;
    }
  }

  /**
   * Migrate to schema v3: adds isbn_lookup_attempted and cover_lookup_attempted columns
   * to the books table so failed enrichment attempts are remembered across sessions.
   */
  private static async migrateToSchemaV3(): Promise<void> {
    try {
      console.log("[SavedCropsStorage] Starting schema v3 migration...");

      // ALTER TABLE doesn't support IF NOT EXISTS; catch the duplicate-column error.
      try {
        await this.db.execAsync(
          "ALTER TABLE books ADD COLUMN isbn_lookup_attempted INTEGER DEFAULT 0",
        );
        console.log("[SavedCropsStorage] ✓ Added isbn_lookup_attempted column");
      } catch (e: any) {
        if (!String(e?.message ?? e).includes("duplicate column name")) throw e;
        console.log(
          "[SavedCropsStorage] isbn_lookup_attempted already exists, skipping",
        );
      }

      try {
        await this.db.execAsync(
          "ALTER TABLE books ADD COLUMN cover_lookup_attempted INTEGER DEFAULT 0",
        );
        console.log(
          "[SavedCropsStorage] ✓ Added cover_lookup_attempted column",
        );
      } catch (e: any) {
        if (!String(e?.message ?? e).includes("duplicate column name")) throw e;
        console.log(
          "[SavedCropsStorage] cover_lookup_attempted already exists, skipping",
        );
      }

      console.log("[SavedCropsStorage] ✓ Schema v3 migration complete");
    } catch (error) {
      console.error("[SavedCropsStorage] ✗ Migration to v3 failed:", error);
      throw error;
    }
  }

  /**
   * Migrate to schema v8: adds notes column to crops table
   */
  private static async migrateToSchemaV9(): Promise<void> {
    try {
      console.log("[SavedCropsStorage] Starting schema v9 migration...");
      try {
        await this.db.execAsync(
          "ALTER TABLE books ADD COLUMN checkout_history TEXT",
        );
        console.log(
          "[SavedCropsStorage] ✓ Added checkout_history column to books",
        );
      } catch (e: any) {
        if (e?.message?.includes("duplicate column name")) {
          console.log(
            "[SavedCropsStorage] checkout_history column already exists, skipping",
          );
        } else {
          throw e;
        }
      }
      console.log("[SavedCropsStorage] ✓ Schema v9 migration complete");
    } catch (error) {
      console.error("[SavedCropsStorage] ✗ Migration to v9 failed:", error);
      throw error;
    }
  }

  private static async migrateToSchemaV10(): Promise<void> {
    try {
      console.log("[SavedCropsStorage] Starting schema v10 migration...");
      try {
        await this.db.execAsync(
          "ALTER TABLE gardens ADD COLUMN private INTEGER DEFAULT 0",
        );
        console.log("[SavedCropsStorage] ✓ Added private column to gardens");
      } catch (e: any) {
        if (e?.message?.includes("duplicate column name")) {
          console.log(
            "[SavedCropsStorage] private column already exists, skipping",
          );
        } else {
          throw e;
        }
      }
      console.log("[SavedCropsStorage] ✓ Schema v10 migration complete");
    } catch (error) {
      console.error("[SavedCropsStorage] ✗ Migration to v10 failed:", error);
      throw error;
    }
  }

  private static async migrateToSchemaV14(): Promise<void> {
    try {
      console.log("[SavedCropsStorage] Starting schema v14 migration...");
      try {
        await this.db.execAsync(
          "ALTER TABLE crops ADD COLUMN tile_template TEXT",
        );
        console.log(
          "[SavedCropsStorage] ✓ Added tile_template column to crops",
        );
      } catch (e: any) {
        if (e?.message?.includes("duplicate column name")) {
          console.log(
            "[SavedCropsStorage] tile_template column already exists, skipping",
          );
        } else {
          throw e;
        }
      }
      console.log("[SavedCropsStorage] ✓ Schema v14 migration complete");
    } catch (error) {
      console.error("[SavedCropsStorage] ✗ Migration to v14 failed:", error);
      throw error;
    }
  }

  private static async migrateToSchemaV15(): Promise<void> {
    try {
      console.log("[SavedCropsStorage] Starting schema v15 migration...");
      try {
        await this.db.execAsync(
          "ALTER TABLE gardens ADD COLUMN created_by TEXT",
        );
        console.log("[SavedCropsStorage] ✓ Added created_by column to gardens");
      } catch (e: any) {
        if (e?.message?.includes("duplicate column name")) {
          console.log(
            "[SavedCropsStorage] created_by column already exists, skipping",
          );
        } else {
          throw e;
        }
      }
      console.log("[SavedCropsStorage] ✓ Schema v15 migration complete");
    } catch (error) {
      console.error("[SavedCropsStorage] ✗ Migration to v15 failed:", error);
      throw error;
    }
  }

  private static async migrateToSchemaV16(): Promise<void> {
    try {
      console.log("[SavedCropsStorage] Starting schema v16 migration...");
      const columnDefs: [string, string][] = [
        ["created_by", "TEXT"],
        ["created_by_display_name", "TEXT"],
      ];
      for (const [col, def] of columnDefs) {
        try {
          await this.db.execAsync(`ALTER TABLE crops ADD COLUMN ${col} ${def}`);
          console.log(`[SavedCropsStorage] ✓ Added ${col} column to crops`);
        } catch (e: any) {
          if (e?.message?.includes("duplicate column name")) {
            console.log(
              `[SavedCropsStorage] ${col} column already exists, skipping`,
            );
          } else {
            throw e;
          }
        }
      }
      console.log("[SavedCropsStorage] ✓ Schema v16 migration complete");
    } catch (error) {
      console.error("[SavedCropsStorage] ✗ Migration to v16 failed:", error);
      throw error;
    }
  }

  private static async migrateToSchemaV17(): Promise<void> {
    try {
      console.log("[SavedCropsStorage] Starting schema v17 migration...");
      try {
        await this.db.execAsync(
          "ALTER TABLE books ADD COLUMN title_checkout_history TEXT",
        );
        console.log(
          "[SavedCropsStorage] ✓ Added title_checkout_history column to books",
        );
      } catch (e: any) {
        if (e?.message?.includes("duplicate column name")) {
          console.log(
            "[SavedCropsStorage] title_checkout_history column already exists, skipping",
          );
        } else {
          throw e;
        }
      }
      console.log("[SavedCropsStorage] ✓ Schema v17 migration complete");
    } catch (error) {
      console.error("[SavedCropsStorage] ✗ Migration to v17 failed:", error);
      throw error;
    }
  }

  private static async migrateToSchemaV18(): Promise<void> {
    try {
      console.log("[SavedCropsStorage] Starting schema v18 migration...");
      try {
        await this.db.execAsync(
          "ALTER TABLE books ADD COLUMN author_checkout_history TEXT",
        );
        console.log(
          "[SavedCropsStorage] ✓ Added author_checkout_history column to books",
        );
      } catch (e: any) {
        if (e?.message?.includes("duplicate column name")) {
          console.log(
            "[SavedCropsStorage] author_checkout_history column already exists, skipping",
          );
        } else {
          throw e;
        }
      }
      console.log("[SavedCropsStorage] ✓ Schema v18 migration complete");
    } catch (error) {
      console.error("[SavedCropsStorage] ✗ Migration to v18 failed:", error);
      throw error;
    }
  }

  private static async migrateToSchemaV19(): Promise<void> {
    try {
      console.log("[SavedCropsStorage] Starting schema v19 migration...");
      try {
        await this.db.execAsync(
          "ALTER TABLE books ADD COLUMN title_presence TEXT",
        );
        console.log(
          "[SavedCropsStorage] ✓ Added title_presence column to books",
        );
      } catch (e: any) {
        if (e?.message?.includes("duplicate column name")) {
          console.log(
            "[SavedCropsStorage] title_presence column already exists, skipping",
          );
        } else {
          throw e;
        }
      }
      console.log("[SavedCropsStorage] ✓ Schema v19 migration complete");
    } catch (error) {
      console.error("[SavedCropsStorage] ✗ Migration to v19 failed:", error);
      throw error;
    }
  }

  /**
   * Migrate to schema v24: public metadata (openLibraryData) now syncs to the server, so books
   * holding more than an ISBN are marked dirty/unsynced and re-uploaded once. last_edited is left
   * alone, so the server only fills the value where it has none.
   */
  private static async migrateToSchemaV24(): Promise<void> {
    try {
      console.log("[SavedCropsStorage] Starting schema v24 migration...");
      const rows: Array<{ crop_id: string; item_barcode: string; openLibraryData: string }> =
        await this.db.getAllAsync(
          "SELECT crop_id, item_barcode, openLibraryData FROM books WHERE deleted = 0 AND openLibraryData IS NOT NULL",
        );
      const cropIds = new Set<string>();
      for (const row of rows) {
        let hasRichData = false;
        try {
          const parsed = JSON.parse(row.openLibraryData);
          hasRichData =
            !!parsed &&
            typeof parsed === "object" &&
            Object.entries(parsed).some(
              ([key, value]) => key !== "Item_isbn" && value !== undefined && value !== null,
            );
        } catch {
          hasRichData = false;
        }
        if (!hasRichData) continue;
        await this.db.runAsync(
          "UPDATE books SET isDirty = 1, isSynced = 0 WHERE crop_id = ? AND item_barcode = ?",
          [row.crop_id, row.item_barcode],
        );
        cropIds.add(row.crop_id);
      }
      for (const cropId of cropIds) {
        await this.db.runAsync("UPDATE crops SET isDirty = 1 WHERE crop_id = ?", [cropId]);
      }
      console.log(
        `[SavedCropsStorage] ✓ Schema v24 migration complete (${cropIds.size} crops queued)`,
      );
    } catch (error) {
      console.error("[SavedCropsStorage] ✗ Migration to v24 failed:", error);
      throw error;
    }
  }

  /**
   * Migrate to schema v23: item checkout history now syncs to the server, so books that
   * already hold it are marked dirty/unsynced and re-uploaded once. last_edited is left alone,
   * so the server only fills the value where it has none and never overrides newer edits.
   */
  private static async migrateToSchemaV23(): Promise<void> {
    try {
      console.log("[SavedCropsStorage] Starting schema v23 migration...");
      await this.db.execAsync(
        `UPDATE crops SET isDirty = 1
         WHERE crop_id IN (
           SELECT DISTINCT crop_id FROM books
           WHERE checkout_history IS NOT NULL AND deleted = 0
         )`,
      );
      await this.db.execAsync(
        `UPDATE books SET isDirty = 1, isSynced = 0
         WHERE checkout_history IS NOT NULL AND deleted = 0`,
      );
      console.log("[SavedCropsStorage] ✓ Schema v23 migration complete");
    } catch (error) {
      console.error("[SavedCropsStorage] ✗ Migration to v23 failed:", error);
      throw error;
    }
  }

  private static async migrateToSchemaV21(): Promise<void> {
    try {
      console.log("[SavedCropsStorage] Starting schema v21 migration...");
      try {
        await this.db.execAsync(
          "ALTER TABLE books ADD COLUMN health_reason TEXT",
        );
        console.log("[SavedCropsStorage] ✓ Added health_reason column to books");
      } catch (e: any) {
        if (e?.message?.includes("duplicate column name")) {
          console.log(
            "[SavedCropsStorage] health_reason column already exists, skipping",
          );
        } else {
          throw e;
        }
      }
      console.log("[SavedCropsStorage] ✓ Schema v21 migration complete");
    } catch (error) {
      console.error("[SavedCropsStorage] ✗ Migration to v21 failed:", error);
      throw error;
    }
  }

  private static async migrateToSchemaV20(): Promise<void> {
    try {
      console.log("[SavedCropsStorage] Starting schema v20 migration...");
      try {
        await this.db.execAsync("ALTER TABLE crops ADD COLUMN cultivation TEXT");
        console.log("[SavedCropsStorage] ✓ Added cultivation column to crops");
      } catch (e: any) {
        if (e?.message?.includes("duplicate column name")) {
          console.log(
            "[SavedCropsStorage] cultivation column already exists, skipping",
          );
        } else {
          throw e;
        }
      }
      console.log("[SavedCropsStorage] ✓ Schema v20 migration complete");
    } catch (error) {
      console.error("[SavedCropsStorage] ✗ Migration to v20 failed:", error);
      throw error;
    }
  }

  private static async migrateToSchemaV13(): Promise<void> {
    try {
      console.log("[SavedCropsStorage] Starting schema v13 migration...");
      const columnDefs: [string, string][] = [
        ["is_dirty", "INTEGER DEFAULT 0"],
        ["owned_by", "TEXT"],
        ["last_edited_date", "TEXT"],
        ["created_by_name", "TEXT"],
      ];
      for (const [col, def] of columnDefs) {
        try {
          await this.db.execAsync(
            `ALTER TABLE gardens ADD COLUMN ${col} ${def}`,
          );
          console.log(`[SavedCropsStorage] ✓ Added ${col} column to gardens`);
        } catch (e: any) {
          if (e?.message?.includes("duplicate column name")) {
            console.log(
              `[SavedCropsStorage] ${col} column already exists, skipping`,
            );
          } else {
            throw e;
          }
        }
      }
      console.log("[SavedCropsStorage] ✓ Schema v13 migration complete");
    } catch (error) {
      console.error("[SavedCropsStorage] ✗ Migration to v13 failed:", error);
      throw error;
    }
  }

  private static async migrateToSchemaV12(): Promise<void> {
    try {
      console.log("[SavedCropsStorage] Starting schema v12 migration...");
      try {
        await this.db.execAsync(
          "ALTER TABLE crops ADD COLUMN notified_target TEXT",
        );
        console.log("[SavedCropsStorage] ✓ Added notified_target column");
      } catch (e: any) {
        if (e?.message?.includes("duplicate column name")) {
          console.log(
            "[SavedCropsStorage] notified_target column already exists, skipping",
          );
        } else {
          throw e;
        }
      }
      console.log("[SavedCropsStorage] ✓ Schema v12 migration complete");
    } catch (error) {
      console.error("[SavedCropsStorage] ✗ Migration to v12 failed:", error);
      throw error;
    }
  }

  private static async migrateToSchemaV8(): Promise<void> {
    try {
      console.log("[SavedCropsStorage] Starting schema v8 migration...");
      try {
        await this.db.execAsync("ALTER TABLE crops ADD COLUMN notes TEXT");
        console.log("[SavedCropsStorage] ✓ Added notes column to crops");
      } catch (e: any) {
        if (e?.message?.includes("duplicate column name")) {
          console.log(
            "[SavedCropsStorage] notes column already exists, skipping",
          );
        } else {
          throw e;
        }
      }
      console.log("[SavedCropsStorage] ✓ Schema v8 migration complete");
    } catch (error) {
      console.error("[SavedCropsStorage] ✗ Migration to v8 failed:", error);
      throw error;
    }
  }

  /**
   * Migrate to schema v4: adds last_synced_at column to crops table
   * so delta-sync timestamps survive app restarts.
   */
  private static async migrateToSchemaV4(): Promise<void> {
    try {
      console.log("[SavedCropsStorage] Starting schema v4 migration...");
      try {
        await this.db.execAsync(
          "ALTER TABLE crops ADD COLUMN last_synced_at TEXT",
        );
        console.log("[SavedCropsStorage] ✓ Added last_synced_at column");
      } catch (e: any) {
        if (!String(e?.message ?? e).includes("duplicate column name")) throw e;
        console.log(
          "[SavedCropsStorage] last_synced_at already exists, skipping",
        );
      }
      console.log("[SavedCropsStorage] ✓ Schema v4 migration complete");
    } catch (error) {
      console.error("[SavedCropsStorage] ✗ Migration to v4 failed:", error);
      throw error;
    }
  }

  /**
   * Migrate to schema v5: adds isSynced column to books table
   * so server-confirmed upload state survives app restarts.
   */
  private static async migrateToSchemaV5(): Promise<void> {
    try {
      console.log("[SavedCropsStorage] Starting schema v5 migration...");
      try {
        await this.db.execAsync(
          "ALTER TABLE books ADD COLUMN isSynced INTEGER DEFAULT 0",
        );
        console.log("[SavedCropsStorage] ✓ Added isSynced column");
      } catch (e: any) {
        if (!String(e?.message ?? e).includes("duplicate column name")) throw e;
        console.log("[SavedCropsStorage] isSynced already exists, skipping");
      }
      console.log("[SavedCropsStorage] ✓ Schema v5 migration complete");
    } catch (error) {
      console.error("[SavedCropsStorage] ✗ Migration to v5 failed:", error);
      throw error;
    }
  }

  /**
   * Migrate to schema v6: adds cultivations table for per-garden saved filter sets.
   */
  private static async migrateToSchemaV6(): Promise<void> {
    try {
      console.log("[SavedCropsStorage] Starting schema v6 migration...");
      await this.db.execAsync(`
        CREATE TABLE IF NOT EXISTS cultivations (
          cultivation_id TEXT PRIMARY KEY,
          garden_id TEXT NOT NULL,
          data TEXT NOT NULL,
          edited_date TEXT,
          deleted INTEGER DEFAULT 0,
          FOREIGN KEY (garden_id) REFERENCES gardens (garden_id) ON DELETE CASCADE
        );
      `);
      try {
        await this.db.execAsync(
          "CREATE INDEX IF NOT EXISTS idx_cultivations_garden ON cultivations (garden_id)",
        );
      } catch (_) {
        // Index may already exist
      }
      console.log("[SavedCropsStorage] ✓ Schema v6 migration complete");
    } catch (error) {
      console.error("[SavedCropsStorage] ✗ Migration to v6 failed:", error);
      throw error;
    }
  }

  /**
   * Migrate to schema v7: adds tile_templates table for per-garden social tile templates.
   */
  private static async migrateToSchemaV7(): Promise<void> {
    try {
      console.log("[SavedCropsStorage] Starting schema v7 migration...");
      await this.db.execAsync(`
        CREATE TABLE IF NOT EXISTS tile_templates (
          template_id TEXT PRIMARY KEY,
          garden_id TEXT NOT NULL,
          data TEXT NOT NULL,
          edited_date TEXT,
          deleted INTEGER DEFAULT 0,
          FOREIGN KEY (garden_id) REFERENCES gardens (garden_id) ON DELETE CASCADE
        );
      `);
      try {
        await this.db.execAsync(
          "CREATE INDEX IF NOT EXISTS idx_tile_templates_garden ON tile_templates (garden_id)",
        );
      } catch (_) {
        // Index may already exist
      }
      console.log("[SavedCropsStorage] ✓ Schema v7 migration complete");
    } catch (error) {
      console.error("[SavedCropsStorage] ✗ Migration to v7 failed:", error);
      throw error;
    }
  }

  /**
   * Migrate to schema v11: change crops PRIMARY KEY to composite (crop_id, garden_id).
   *
   * With the old single-column PK (crop_id), moveCrop() had to write the
   * soft-delete for the source garden BEFORE writing the destination garden, because
   * both calls targeted the same SQLite row via INSERT OR REPLACE.  Writing in the
   * wrong order caused the destination write to be overwritten by the source-delete
   * write, silently losing the crop from the target garden.
   *
   * With a composite PK the two writes target *different* rows —
   * (cropId, fromGardenId) and (cropId, toGardenId) — so they cannot collide and
   * order of execution no longer matters.
   *
   * The FOREIGN KEY from books(crop_id) → crops(crop_id) is dropped in the new
   * schema because crop_id is no longer unique in crops (the same crop_id can
   * transiently appear in two gardens during a move).  Cascade cleanup is handled
   * explicitly by hardDeleteCrop / hardDeleteCrops (both delete books first).
   *
   * Migration strategy:
   *   1. Rename crops  → crops_old
   *   2. Create new crops table with PRIMARY KEY (crop_id, garden_id)
   *   3. Copy all rows from crops_old
   *   4. Drop crops_old
   *   5. Rename books  → books_old
   *   6. Create new books table without the FK to crops
   *   7. Copy all rows from books_old
   *   8. Drop books_old
   *   9. Recreate indexes
   */
  private static async migrateToSchemaV11(): Promise<void> {
    try {
      console.log("[SavedCropsStorage] Starting schema v11 migration...");

      await this.db.execAsync("BEGIN TRANSACTION");

      try {
        // ── Crops table ────────────────────────────────────────────────────────
        await this.db.execAsync("ALTER TABLE crops RENAME TO crops_old");

        await this.db.execAsync(`
          CREATE TABLE crops (
            crop_id TEXT NOT NULL,
            name TEXT NOT NULL,
            type TEXT,
            notes TEXT,
            notified_target TEXT,
            created_date TEXT DEFAULT (datetime('now')),
            edited_date TEXT DEFAULT (datetime('now')),
            image_url TEXT,
            deleted INTEGER DEFAULT 0,
            garden_id TEXT NOT NULL,
            isDirty INTEGER DEFAULT 0,
            isLocalOnly INTEGER DEFAULT 0,
            imageNeedsUpload INTEGER DEFAULT 0,
            searchParams TEXT,
            last_synced_at TEXT,
            PRIMARY KEY (crop_id, garden_id)
          );
        `);

        await this.db.execAsync(`
          INSERT INTO crops
            (crop_id, name, type, notes, created_date, edited_date, image_url,
             deleted, garden_id, isDirty, isLocalOnly, imageNeedsUpload,
             searchParams, last_synced_at)
          SELECT
            crop_id, name, type, notes, created_date, edited_date, image_url,
            deleted, garden_id, isDirty, isLocalOnly, imageNeedsUpload,
            searchParams, last_synced_at
          FROM crops_old;
        `);

        await this.db.execAsync("DROP TABLE crops_old");
        console.log(
          "[SavedCropsStorage] ✓ Recreated crops table with composite PK",
        );

        // ── Books table ────────────────────────────────────────────────────────
        // Drop the FK to crops(crop_id) — crop_id is no longer unique in crops
        // after the composite-PK change.  Cascade cleanup is done explicitly in
        // hardDeleteCrop / hardDeleteCrops.
        await this.db.execAsync("ALTER TABLE books RENAME TO books_old");

        await this.db.execAsync(`
          CREATE TABLE books (
            crop_id TEXT NOT NULL,
            item_barcode TEXT NOT NULL,
            author TEXT,
            title TEXT,
            cover_url TEXT,
            notes TEXT,
            user_selected INTEGER DEFAULT 0,
            user_status TEXT,
            item_library_code TEXT,
            item_call_number TEXT,
            item_collection TEXT,
            item_type TEXT,
            item_status TEXT,
            catalog_author TEXT,
            catalog_title TEXT,
            item_category1 TEXT,
            item_category2 TEXT,
            item_category3 TEXT,
            item_category4 TEXT,
            item_category5 TEXT,
            item_created_date TEXT,
            item_last_activity_date TEXT,
            item_legacy_total_charges INTEGER,
            item_price REAL,
            time_frame INTEGER,
            average_annual_turnover REAL,
            last_edited TEXT,
            deleted INTEGER DEFAULT 0,
            isDirty INTEGER DEFAULT 0,
            isSynced INTEGER DEFAULT 0,
            isOnlyCopy INTEGER,
            dataSource TEXT,
            openLibraryData TEXT,
            isbn_lookup_attempted INTEGER DEFAULT 0,
            cover_lookup_attempted INTEGER DEFAULT 0,
            checkout_history TEXT,
            title_checkout_history TEXT,
            author_checkout_history TEXT,
            title_presence TEXT,
            health_reason TEXT,
            PRIMARY KEY (crop_id, item_barcode)
          );
        `);

        await this.db.execAsync(`
          INSERT INTO books (
            crop_id, item_barcode, author, title, cover_url, notes, user_selected,
            user_status, item_library_code, item_call_number, item_collection,
            item_type, item_status, catalog_author, catalog_title, item_category1,
            item_category2, item_category3, item_category4, item_category5,
            item_created_date, item_last_activity_date, item_legacy_total_charges,
            item_price, time_frame, average_annual_turnover, last_edited, deleted,
            isDirty, isSynced, isOnlyCopy, dataSource, openLibraryData,
            isbn_lookup_attempted, cover_lookup_attempted, checkout_history,
            title_checkout_history, author_checkout_history
          )
          SELECT
            crop_id, item_barcode, author, title, cover_url, notes, user_selected,
            user_status, item_library_code, item_call_number, item_collection,
            item_type, item_status, catalog_author, catalog_title, item_category1,
            item_category2, item_category3, item_category4, item_category5,
            item_created_date, item_last_activity_date, item_legacy_total_charges,
            item_price, time_frame, average_annual_turnover, last_edited, deleted,
            isDirty, isSynced, isOnlyCopy, dataSource, openLibraryData,
            isbn_lookup_attempted, cover_lookup_attempted, checkout_history,
            title_checkout_history, author_checkout_history
          FROM books_old;
        `);

        await this.db.execAsync("DROP TABLE books_old");
        console.log(
          "[SavedCropsStorage] ✓ Recreated books table without FK to crops",
        );

        // ── Recreate indexes ───────────────────────────────────────────────────
        await this.db.execAsync(
          "CREATE INDEX IF NOT EXISTS idx_crops_garden ON crops (garden_id)",
        );
        await this.db.execAsync(
          "CREATE INDEX IF NOT EXISTS idx_crops_deleted ON crops (deleted)",
        );
        await this.db.execAsync(
          "CREATE INDEX IF NOT EXISTS idx_books_crop ON books (crop_id)",
        );
        await this.db.execAsync(
          "CREATE INDEX IF NOT EXISTS idx_books_barcode ON books (item_barcode)",
        );
        await this.db.execAsync(
          "CREATE INDEX IF NOT EXISTS idx_books_dirty ON books (crop_id, isDirty) WHERE isDirty = 1",
        );
        await this.db.execAsync(
          "CREATE INDEX IF NOT EXISTS idx_books_status ON books (user_status)",
        );

        await this.db.execAsync("COMMIT");
        console.log("[SavedCropsStorage] ✓ Schema v11 migration complete");
      } catch (innerErr) {
        await this.db.execAsync("ROLLBACK");
        throw innerErr;
      }
    } catch (error) {
      console.error("[SavedCropsStorage] ✗ Migration to v11 failed:", error);
      throw error;
    }
  }

  /**
   * Migrate from old schema (v1) to new schema (v2)
   * Drops all tables and recreates with new structure
   */
  private static async migrateToSchemaV2(): Promise<void> {
    try {
      console.log("[SavedCropsStorage] Starting schema v2 migration...");

      // Drop all existing tables (data will be lost, but this is expected per user requirements)
      await this.db.execAsync("DROP TABLE IF EXISTS books");
      await this.db.execAsync("DROP TABLE IF EXISTS crops");
      await this.db.execAsync("DROP TABLE IF EXISTS gardens");
      await this.db.execAsync("DROP TABLE IF EXISTS app_metadata");

      console.log("[SavedCropsStorage] ✓ Dropped old tables");

      // Tables will be recreated by the initialization code
      // Set schema version to 2 after migration completes (done at end of init)
    } catch (error) {
      console.error("[SavedCropsStorage] ✗ Migration failed:", error);
      throw error;
    }
  }

  // Database initialization
  static async initializeDatabase() {
    if (isWeb) {
      // Web fallback - use existing AsyncStorage approach
      return null;
    }

    if (!SQLite) {
      throw new Error("SQLite is not available on this platform");
    }

    if (this.isInitialized && this.db) {
      return this.db;
    }

    if (this.isInitializing) {
      // Wait for initialization to complete
      while (this.isInitializing) {
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      return this.db;
    }

    try {
      this.isInitializing = true;

      this.db = await SQLite.openDatabaseAsync("saved_crops.db");

      // Check schema version and migrate if needed
      const schemaVersion = await this.checkSchemaVersion();
      console.log(
        `[SavedCropsStorage] Current schema version: ${schemaVersion}`,
      );

      if (schemaVersion < 2) {
        console.log(
          `[SavedCropsStorage] Migrating from schema v${schemaVersion} to v2...`,
        );
        await this.migrateToSchemaV2();
      }

      // Gardens table - aligned with remote schema
      await this.db.execAsync(`
        CREATE TABLE IF NOT EXISTS gardens (
          garden_id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          created_date TEXT DEFAULT (datetime('now')),
          edited_date TEXT DEFAULT (datetime('now')),
          deleted INTEGER DEFAULT 0,
          
          storageType TEXT,
          source TEXT,
          needsSync INTEGER DEFAULT 0,
          lastSyncedToDatabase TEXT,
          password TEXT,
          isProtected INTEGER DEFAULT 0
        );
      `);

      // Crops table — composite PK (crop_id, garden_id) so the same crop_id can
      // transiently exist in two gardens during a move without row collisions.
      // No FOREIGN KEY on garden_id at the table level; enforced at the app level.
      await this.db.execAsync(`
        CREATE TABLE IF NOT EXISTS crops (
          crop_id TEXT NOT NULL,
          name TEXT NOT NULL,
          type TEXT,
          notes TEXT,
          notified_target TEXT,
          created_date TEXT DEFAULT (datetime('now')),
          edited_date TEXT DEFAULT (datetime('now')),
          image_url TEXT,
          deleted INTEGER DEFAULT 0,
          garden_id TEXT NOT NULL,
          isDirty INTEGER DEFAULT 0,
          isLocalOnly INTEGER DEFAULT 0,
          imageNeedsUpload INTEGER DEFAULT 0,
          searchParams TEXT,
          last_synced_at TEXT,
          tile_template TEXT,
          created_by TEXT,
          created_by_display_name TEXT,
          cultivation TEXT,
          PRIMARY KEY (crop_id, garden_id)
        );
      `);

      // Books table — no FK to crops because crop_id is no longer unique in
      // crops after the v11 composite-PK migration. Cascade cleanup is done
      // explicitly by hardDeleteCrop / hardDeleteCrops.
      await this.db.execAsync(`
        CREATE TABLE IF NOT EXISTS books (
          crop_id TEXT NOT NULL,
          item_barcode TEXT NOT NULL,
          author TEXT,
          title TEXT,
          cover_url TEXT,
          notes TEXT,
          user_selected INTEGER DEFAULT 0,
          user_status TEXT,
          item_library_code TEXT,
          item_call_number TEXT,
          item_collection TEXT,
          item_type TEXT,
          item_status TEXT,
          catalog_author TEXT,
          catalog_title TEXT,
          item_category1 TEXT,
          item_category2 TEXT,
          item_category3 TEXT,
          item_category4 TEXT,
          item_category5 TEXT,
          item_created_date TEXT,
          item_last_activity_date TEXT,
          item_legacy_total_charges INTEGER,
          item_price REAL,
          time_frame INTEGER,
          average_annual_turnover REAL,
          last_edited TEXT,
          deleted INTEGER DEFAULT 0,
          isDirty INTEGER DEFAULT 0,
          isSynced INTEGER DEFAULT 0,
          isOnlyCopy INTEGER,
          dataSource TEXT,
          openLibraryData TEXT,
          isbn_lookup_attempted INTEGER DEFAULT 0,
          cover_lookup_attempted INTEGER DEFAULT 0,
          checkout_history TEXT,
          title_checkout_history TEXT,
          author_checkout_history TEXT,
          title_presence TEXT,
          health_reason TEXT,
          PRIMARY KEY (crop_id, item_barcode)
        );
      `);

      await this.db.execAsync(`
        CREATE TABLE IF NOT EXISTS app_metadata (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL
        );
      `);

      // Cultivations table — per-garden, JSON blob per row
      await this.db.execAsync(`
        CREATE TABLE IF NOT EXISTS cultivations (
          cultivation_id TEXT PRIMARY KEY,
          garden_id TEXT NOT NULL,
          data TEXT NOT NULL,
          edited_date TEXT,
          deleted INTEGER DEFAULT 0,
          FOREIGN KEY (garden_id) REFERENCES gardens (garden_id) ON DELETE CASCADE
        );
      `);

      // Tile templates table — per-garden social tile templates, JSON blob per row
      await this.db.execAsync(`
        CREATE TABLE IF NOT EXISTS tile_templates (
          template_id TEXT PRIMARY KEY,
          garden_id TEXT NOT NULL,
          data TEXT NOT NULL,
          edited_date TEXT,
          deleted INTEGER DEFAULT 0,
          FOREIGN KEY (garden_id) REFERENCES gardens (garden_id) ON DELETE CASCADE
        );
      `);

      // Create indexes for better query performance
      await this.db.execAsync(`
        CREATE INDEX IF NOT EXISTS idx_crops_garden ON crops (garden_id);
      `);

      await this.db.execAsync(`
        CREATE INDEX IF NOT EXISTS idx_crops_deleted ON crops (deleted);
      `);

      await this.db.execAsync(`
        CREATE INDEX IF NOT EXISTS idx_books_crop ON books (crop_id);
      `);

      await this.db.execAsync(`
        CREATE INDEX IF NOT EXISTS idx_books_barcode ON books (item_barcode);
      `);

      await this.db.execAsync(`
        CREATE INDEX IF NOT EXISTS idx_books_dirty ON books (crop_id, isDirty) WHERE isDirty = 1;
      `);

      await this.db.execAsync(`
        CREATE INDEX IF NOT EXISTS idx_books_status ON books (user_status);
      `);

      await this.db.execAsync(`
        CREATE INDEX IF NOT EXISTS idx_cultivations_garden ON cultivations (garden_id);
      `);

      await this.db.execAsync(`
        CREATE INDEX IF NOT EXISTS idx_tile_templates_garden ON tile_templates (garden_id);
      `);

      // Migrate to v3 if needed (adds isbn_lookup_attempted + cover_lookup_attempted)
      if (schemaVersion < 3) {
        console.log(
          `[SavedCropsStorage] Migrating from schema v${schemaVersion} to v3...`,
        );
        await this.migrateToSchemaV3();
      }

      // Migrate to v4 if needed (adds last_synced_at on crops for delta-sync)
      if (schemaVersion < 4) {
        console.log(
          `[SavedCropsStorage] Migrating from schema v${schemaVersion} to v4...`,
        );
        await this.migrateToSchemaV4();
      }

      // Migrate to v5 if needed (adds isSynced on books for upload-tracking)
      if (schemaVersion < 5) {
        console.log(
          `[SavedCropsStorage] Migrating from schema v${schemaVersion} to v5...`,
        );
        await this.migrateToSchemaV5();
      }

      // Migrate to v6 if needed (adds cultivations table)
      if (schemaVersion < 6) {
        console.log(
          `[SavedCropsStorage] Migrating from schema v${schemaVersion} to v6...`,
        );
        await this.migrateToSchemaV6();
      }

      // Migrate to v7 if needed (adds tile_templates table)
      if (schemaVersion < 7) {
        console.log(
          `[SavedCropsStorage] Migrating from schema v${schemaVersion} to v7...`,
        );
        await this.migrateToSchemaV7();
      }

      // Migrate to v8 if needed (adds notes column to crops)
      if (schemaVersion < 8) {
        console.log(
          `[SavedCropsStorage] Migrating from schema v${schemaVersion} to v8...`,
        );
        await this.migrateToSchemaV8();
      }

      // Migrate to v9 if needed (adds checkout_history column to books)
      if (schemaVersion < 9) {
        console.log(
          `[SavedCropsStorage] Migrating from schema v${schemaVersion} to v9...`,
        );
        await this.migrateToSchemaV9();
      }

      // Migrate to v10 if needed (adds private column to gardens)
      if (schemaVersion < 10) {
        console.log(
          `[SavedCropsStorage] Migrating from schema v${schemaVersion} to v10...`,
        );
        await this.migrateToSchemaV10();
      }

      // Migrate to v11 if needed (composite PK on crops: crop_id + garden_id)
      if (schemaVersion < 11) {
        console.log(
          `[SavedCropsStorage] Migrating from schema v${schemaVersion} to v11...`,
        );
        await this.migrateToSchemaV11();
      }

      // Migrate to v12 if needed (adds notified_target on crops)
      if (schemaVersion < 12) {
        console.log(
          `[SavedCropsStorage] Migrating from schema v${schemaVersion} to v12...`,
        );
        await this.migrateToSchemaV12();
      }

      // Migrate to v13 if needed (adds is_dirty, owned_by, last_edited_date, created_by_name to gardens)
      if (schemaVersion < 13) {
        console.log(
          `[SavedCropsStorage] Migrating from schema v${schemaVersion} to v13...`,
        );
        await this.migrateToSchemaV13();
      }

      // Migrate to v14 if needed (adds tile_template to crops)
      if (schemaVersion < 14) {
        console.log(
          `[SavedCropsStorage] Migrating from schema v${schemaVersion} to v14...`,
        );
        await this.migrateToSchemaV14();
      }

      // Migrate to v15 if needed (adds created_by to gardens)
      if (schemaVersion < 15) {
        console.log(
          `[SavedCropsStorage] Migrating from schema v${schemaVersion} to v15...`,
        );
        await this.migrateToSchemaV15();
      }

      // Migrate to v16 if needed (adds crop creator fields)
      if (schemaVersion < 16) {
        console.log(
          `[SavedCropsStorage] Migrating from schema v${schemaVersion} to v16...`,
        );
        await this.migrateToSchemaV16();
      }

      // Migrate to v17 if needed (adds title_checkout_history column to books)
      if (schemaVersion < 17) {
        console.log(
          `[SavedCropsStorage] Migrating from schema v${schemaVersion} to v17...`,
        );
        await this.migrateToSchemaV17();
      }

      // Migrate to v18 if needed (adds author_checkout_history column to books)
      if (schemaVersion < 18) {
        console.log(
          `[SavedCropsStorage] Migrating from schema v${schemaVersion} to v18...`,
        );
        await this.migrateToSchemaV18();
      }

      // Migrate to v19 if needed (adds title_presence column to books)
      if (schemaVersion < 19) {
        console.log(
          `[SavedCropsStorage] Migrating from schema v${schemaVersion} to v19...`,
        );
        await this.migrateToSchemaV19();
      }

      // Migrate to v20 if needed (adds cultivation column to crops)
      if (schemaVersion < 20) {
        console.log(
          `[SavedCropsStorage] Migrating from schema v${schemaVersion} to v20...`,
        );
        await this.migrateToSchemaV20();
      }

      // Migrate to v21 if needed (adds health_reason column to books)
      if (schemaVersion < 21) {
        console.log(
          `[SavedCropsStorage] Migrating from schema v${schemaVersion} to v21...`,
        );
        await this.migrateToSchemaV21();
      }

      // Migrate to v23 if needed (queues books that already hold item checkout history for upload).
      // There is no v22 step: it only queued title history, which no longer syncs.
      if (schemaVersion < 23) {
        console.log(
          `[SavedCropsStorage] Migrating from schema v${schemaVersion} to v23...`,
        );
        await this.migrateToSchemaV23();
      }

      // Migrate to v24 if needed (queues books holding public metadata for upload)
      if (schemaVersion < 24) {
        console.log(
          `[SavedCropsStorage] Migrating from schema v${schemaVersion} to v24...`,
        );
        await this.migrateToSchemaV24();
      }

      // Set schema version to 24
      await this.db.runAsync(
        "INSERT OR REPLACE INTO app_metadata (key, value) VALUES (?, ?)",
        ["schema_version", "24"],
      );
      console.log("[SavedCropsStorage] ✓ Schema version set to 24");

      this.isInitialized = true;
      console.log("[SavedCropsStorage] Database initialized successfully");
      return this.db;
    } finally {
      this.isInitializing = false;
    }
  }

  // Helper functions for data serialization
  static serializeSearchParams(searchParams: any): string | null {
    if (!searchParams) return null;
    return JSON.stringify(searchParams);
  }

  static deserializeSearchParams(data: string | null): any {
    if (!data) return undefined;
    try {
      return JSON.parse(data);
    } catch (error) {
      console.warn("Error deserializing search params:", error);
      return undefined;
    }
  }

  /**
   * Generate a UUID v4 for books without barcodes
   */
  private static generateUUID(): string {
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(
      /[xy]/g,
      function (c) {
        const r = (Math.random() * 16) | 0;
        const v = c === "x" ? r : (r & 0x3) | 0x8;
        return v.toString(16);
      },
    );
  }

  /**
   * Get or generate a barcode for a book (required for composite PK)
   */
  private static getBookBarcode(book: Book): string {
    // Try to get barcode from humeLibraryData
    const barcode = book.humeLibraryData?.item_barcode;
    if (barcode && barcode.trim()) {
      return barcode.trim();
    }

    // Generate UUID fallback for books without barcodes
    return `UUID-${this.generateUUID()}`;
  }

  /**
   * Serialize a book to flattened database columns (no JSON for humeLibraryData)
   * Reads directly from humeLibraryData nested object
   */
  static serializeBookData(book: Book): any {
    const hld = book.humeLibraryData || {};

    return {
      item_barcode: this.getBookBarcode(book),
      author: book.Author || null,
      title: book.Title || null,
      cover_url: book.CoverURL || null,
      notes: book.notes || null,
      user_selected: book.includeProcessing ? 1 : 0,
      user_status: book.status || null,
      item_library_code: hld.item_library_code || null,
      item_call_number: hld.item_call_number || null,
      item_collection: hld.item_collection || null,
      item_type: hld.item_type || null,
      item_status: hld.item_status || null,
      catalog_author: hld.catalog_author || null,
      catalog_title: hld.catalog_title || null,
      item_category1: hld.item_category1 || null,
      item_category2: hld.item_category2 || null,
      item_category3: hld.item_category3 || null,
      item_category4: hld.item_category4 || null,
      item_category5: hld.item_category5 || null,
      item_created_date: hld.item_created_date || null,
      item_last_activity_date: hld.item_last_activity_date || null,
      item_legacy_total_charges:
        hld.item_legacy_total_charges !== undefined
          ? hld.item_legacy_total_charges
          : null,
      item_price: hld.item_price !== undefined ? hld.item_price : null,
      time_frame: hld.time_frame !== undefined ? hld.time_frame : null,
      average_annual_turnover:
        hld.average_annual_turnover !== undefined
          ? hld.average_annual_turnover
          : null,
      last_edited: book.lastEdited || null,
      deleted: book.deleted === true ? 1 : 0,
      isDirty: book.isDirty === true ? 1 : 0,
      isSynced: book.isSynced === true ? 1 : 0,
      isOnlyCopy:
        book.isOnlyCopy !== undefined ? (book.isOnlyCopy ? 1 : 0) : null,
      dataSource: book.dataSource || null,
      openLibraryData: book.openLibraryData
        ? JSON.stringify(book.openLibraryData)
        : null,
      isbn_lookup_attempted: book.isbnLookupAttempted ? 1 : 0,
      cover_lookup_attempted: book.coverLookupAttempted ? 1 : 0,
      checkout_history: book.checkoutHistory
        ? JSON.stringify(book.checkoutHistory)
        : null,
      title_checkout_history: SavedCropsSQLiteStorage.serializeCheckoutHistoryColumn(
        book.titleCheckoutHistory,
        book.titleCheckoutTotalItems,
      ),
      author_checkout_history: SavedCropsSQLiteStorage.serializeCheckoutHistoryColumn(
        book.authorCheckoutHistory,
        book.authorCheckoutTotalItems,
      ),
      title_presence: book.titlePresence
        ? JSON.stringify(book.titlePresence)
        : null,
      health_reason: book.healthReasons?.length
        ? JSON.stringify(normaliseHealthReasons(book.healthReasons))
        : null,
    };
  }

  /**
   * Stores the item count alongside a title/author history in one JSON column.
   * Without a count the plain array is kept, matching rows saved before counts existed.
   */
  static serializeCheckoutHistoryColumn(
    history: Book["titleCheckoutHistory"],
    totalItems: number | undefined,
  ): string | null {
    if (totalItems === undefined) {
      return history ? JSON.stringify(history) : null;
    }
    return JSON.stringify({ months: history ?? [], totalItems });
  }

  static parseCheckoutHistoryColumn(data: string | null): {
    months: Book["titleCheckoutHistory"];
    totalItems: number | undefined;
  } {
    if (!data) return { months: undefined, totalItems: undefined };
    try {
      const parsed = JSON.parse(data);
      if (Array.isArray(parsed)) {
        return { months: parsed, totalItems: undefined };
      }
      return {
        months: Array.isArray(parsed?.months) ? parsed.months : undefined,
        totalItems:
          typeof parsed?.totalItems === "number" ? parsed.totalItems : undefined,
      };
    } catch {
      return { months: undefined, totalItems: undefined };
    }
  }

  /**
   * Deserialize book from flattened database columns
   * Reconstructs humeLibraryData object for app compatibility
   */
  static deserializeBookData(row: any): Book {
    const parseJSON = (data: string | null) => {
      if (!data) return undefined;
      try {
        return JSON.parse(data);
      } catch {
        return undefined;
      }
    };

    // Reconstruct humeLibraryData object from flat columns
    const humeLibraryData = {
      item_barcode: row.item_barcode || undefined,
      item_library_code: row.item_library_code || undefined,
      item_call_number: row.item_call_number || undefined,
      item_collection: row.item_collection || undefined,
      item_type: row.item_type || undefined,
      item_status: row.item_status || undefined,
      catalog_author: row.catalog_author || undefined,
      catalog_title: row.catalog_title || undefined,
      item_category1: row.item_category1 || undefined,
      item_category2: row.item_category2 || undefined,
      item_category3: row.item_category3 || undefined,
      item_category4: row.item_category4 || undefined,
      item_category5: row.item_category5 || undefined,
      item_created_date: row.item_created_date || undefined,
      item_last_activity_date: row.item_last_activity_date || undefined,
      item_legacy_total_charges:
        row.item_legacy_total_charges !== null
          ? row.item_legacy_total_charges
          : undefined,
      item_price: row.item_price !== null ? row.item_price : undefined,
      time_frame: row.time_frame !== null ? row.time_frame : undefined,
      average_annual_turnover:
        row.average_annual_turnover !== null
          ? row.average_annual_turnover
          : undefined,
    };

    // Only include humeLibraryData if it has at least one non-undefined field
    const hasHumeData = Object.values(humeLibraryData).some(
      (v) => v !== undefined,
    );

    return {
      Author: row.author || "",
      Title: row.title || "",
      CoverURL: row.cover_url || undefined,
      notes: row.notes || undefined,
      status: row.user_status || undefined,
      includeProcessing: Boolean(row.user_selected),
      dataSource: row.dataSource || undefined,
      isOnlyCopy: row.isOnlyCopy !== null ? Boolean(row.isOnlyCopy) : undefined,
      lastEdited: row.last_edited || undefined,
      deleted: row.deleted !== undefined ? Boolean(row.deleted) : undefined,
      isDirty: row.isDirty !== undefined ? Boolean(row.isDirty) : undefined,
      isSynced: Boolean(row.isSynced),
      openLibraryData: parseJSON(row.openLibraryData),
      humeLibraryData: hasHumeData ? humeLibraryData : undefined,
      // Session-only transient flags - reset on every load
      isOnLoan: false,
      isLoadingIsbn: false,
      isLoadingCover: false,
      isLoadingMetadata: false,
      metadataLookupAttempted: false,
      // Persisted attempt flags - read from DB so failed lookups aren't retried
      isbnLookupAttempted: row.isbn_lookup_attempted
        ? Boolean(row.isbn_lookup_attempted)
        : false,
      coverLookupAttempted: row.cover_lookup_attempted
        ? Boolean(row.cover_lookup_attempted)
        : false,
      // Locally persisted checkout history
      checkoutHistory: parseJSON(row.checkout_history),
      ...(() => {
        const title = SavedCropsSQLiteStorage.parseCheckoutHistoryColumn(
          row.title_checkout_history,
        );
        const author = SavedCropsSQLiteStorage.parseCheckoutHistoryColumn(
          row.author_checkout_history,
        );
        return {
          titleCheckoutHistory: title.months,
          titleCheckoutTotalItems: title.totalItems,
          authorCheckoutHistory: author.months,
          authorCheckoutTotalItems: author.totalItems,
        };
      })(),
      titlePresence: parseJSON(row.title_presence),
      healthReasons: (() => {
        // Legacy rows hold a single plain value (e.g. "grubby"), which is not valid JSON.
        const stored = parseJSON(row.health_reason) ?? [row.health_reason];
        const reasons = normaliseHealthReasons(stored);
        return reasons.length ? reasons : undefined;
      })(),
    };
  }

  // Garden operations
  static async saveGardensToStorage(gardens: Garden[]): Promise<void> {
    console.log(
      `[SavedCropsStorage.saveGardensToStorage] Saving ${gardens.length} gardens:`,
      gardens.map((g) => `${g.id} (${g.storageType || "unknown"})`).join(", "),
    );

    if (isWeb) {
      const db = await this.getWebDB();
      for (const garden of gardens) {
        await db.put("gardens", garden);
      }
      console.log(
        `[SavedCropsStorage] ✓ Saved ${gardens.length} gardens to IndexedDB (web)`,
      );
      return;
    }

    const db = await this.initializeDatabase();

    // Use INSERT OR REPLACE without explicit transaction to avoid nested transaction errors
    // SQLite handles atomicity of individual operations
    try {
      for (const garden of gardens) {
        await db.runAsync(
          `INSERT OR REPLACE INTO gardens (garden_id, name, created_date, edited_date, deleted, storageType, source, needsSync, lastSyncedToDatabase, password, isProtected, private, is_dirty, owned_by, last_edited_date, created_by_name, created_by) 
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            garden.id,
            garden.name,
            garden.createdDate || new Date().toISOString(),
            garden.lastModified || new Date().toISOString(), // map lastModified to edited_date
            0, // deleted - gardens not soft-deleted in current implementation
            garden.storageType || null,
            garden.source || null,
            garden.needsSync ? 1 : 0,
            garden.lastSyncedToDatabase || null,
            null, // password field - not in current Garden interface
            garden.isProtected ? 1 : 0,
            garden.visibility === "private" ? 1 : 0,
            (garden as any).isDirty ? 1 : 0,
            (garden as any).ownedBy || null,
            (garden as any).lastEditedDate || null,
            (garden as any).createdByName || null,
            (garden as any).createdBy || null,
          ],
        );
      }

      console.log(
        `[SavedCropsStorage] Saved ${gardens.length} gardens to database`,
      );
    } catch (error) {
      console.error("[SavedCropsStorage] Error saving gardens:", error);
      throw error;
    }
  }

  /**
   * Delete a specific garden from storage (SQLite or AsyncStorage)
   */
  static async deleteGardenFromStorage(gardenId: string): Promise<void> {
    console.log(
      `[SavedCropsStorage.deleteGardenFromStorage] Deleting garden: ${gardenId}`,
    );

    if (isWeb) {
      try {
        const db = await this.getWebDB();
        await db.delete("gardens", gardenId);
        console.log(
          `[SavedCropsStorage] ✓ Deleted garden ${gardenId} from IndexedDB (web)`,
        );
      } catch (error) {
        console.error("Error deleting garden from IndexedDB:", error);
        throw error;
      }
      return;
    }

    // For native, delete from SQLite
    const db = await this.initializeDatabase();

    try {
      const result = await db.runAsync(
        `DELETE FROM gardens WHERE garden_id = ?`,
        [gardenId],
      );
      console.log(
        `[SavedCropsStorage] ✓ Deleted garden ${gardenId} from SQLite (${result.changes || 0} rows affected)`,
      );
    } catch (error) {
      console.error(
        `[SavedCropsStorage] Error deleting garden ${gardenId}:`,
        error,
      );
      throw error;
    }
  }

  static async loadGardensFromStorage(): Promise<Garden[]> {
    console.log(
      "[SavedCropsStorage.loadGardensFromStorage] Loading gardens...",
    );

    if (isWeb) {
      const db = await this.getWebDB();
      const gardens: Garden[] = await db.getAll("gardens");
      console.log(
        `[SavedCropsStorage] ✓ Loaded ${gardens.length} gardens from IndexedDB (web):`,
        gardens
          .map(
            (g: Garden) => `${g.id} (${(g as any).storageType || "unknown"})`,
          )
          .join(", "),
      );
      return gardens;
    }

    const db = await this.initializeDatabase();
    const result = await db.getAllAsync("SELECT * FROM gardens ORDER BY name");

    const gardens = result.map((row: any) => ({
      id: row.garden_id,
      name: row.name,
      cropCount: 0, // Deprecated, calculate dynamically if needed
      lastModified: row.edited_date || row.created_date,
      isProtected: Boolean(row.isProtected),
      storageType: row.storageType as "firebase" | "database" | undefined,
      source: row.source as
        "local" | "database" | "firebase" | "both" | undefined,
      needsSync: Boolean(row.needsSync),
      lastSyncedToDatabase: row.lastSyncedToDatabase || undefined,
      createdDate: row.created_date || undefined,
      visibility: row.private ? ("private" as const) : ("shared" as const),
      isDirty: Boolean(row.is_dirty),
      ownedBy: row.owned_by || undefined,
      lastEditedDate: row.last_edited_date || undefined,
      createdByName: row.created_by_name || undefined,
      createdBy: row.created_by || undefined,
    }));

    console.log(
      `[SavedCropsStorage] ✓ Loaded ${gardens.length} gardens from SQLite:`,
      gardens
        .map((g: Garden) => `${g.id} (${g.storageType || "unknown"})`)
        .join(", "),
    );

    return gardens;
  }

  /**
   * Save only dirty books for a crop (differential update)
   * Uses INSERT OR REPLACE with composite PK, no DELETE operation
   *
   * @param cropId - The crop ID
   * @param dirtyBooks - Array of books with isDirty=true or deleted=true
   * @returns Performance metrics
   */
  static async saveDirtyBooks(
    cropId: string,
    dirtyBooks: Book[],
  ): Promise<{ savedCount: number; duration: number }> {
    if (dirtyBooks.length === 0) {
      console.log(
        `[SavedCropsStorage.saveDirtyBooks] No dirty books to save for crop ${cropId}`,
      );
      return { savedCount: 0, duration: 0 };
    }

    if (isWeb) {
      return this.queueWebOperation(async () => {
        const startTime = performance.now();
        const db = await this.getWebDB();

        const tx = db.transaction("books", "readwrite");
        for (const book of dirtyBooks) {
          await tx.store.put(this.serializeBookForIDB(book, cropId));
        }
        await tx.done;

        // Bump the crop's lastEdited so it's clear when it was last touched
        const cropRow = await db.get("crops", cropId);
        if (cropRow) {
          await db.put("crops", {
            ...cropRow,
            lastEdited: new Date().toISOString(),
          });
        }

        const duration = performance.now() - startTime;
        console.log(
          `[SavedCropsStorage.saveDirtyBooks] ✓ Web (IDB): Saved ${dirtyBooks.length} dirty books for crop ${cropId} in ${duration.toFixed(2)}ms`,
        );
        return { savedCount: dirtyBooks.length, duration };
      });
    }

    // Use operation queue to prevent concurrent transaction conflicts
    return this.queueOperation(async () => {
      const startTime = performance.now();
      const db = await this.initializeDatabase();

      try {
        console.log(
          `[SavedCropsStorage.saveDirtyBooks] Saving ${dirtyBooks.length} dirty books for crop ${cropId}`,
        );

        await db.execAsync("BEGIN TRANSACTION");

        let savedCount = 0;

        // Use INSERT OR REPLACE for each dirty book
        for (const book of dirtyBooks) {
          const serializedBook = this.serializeBookData(book);

          await db.runAsync(
            `INSERT OR REPLACE INTO books (
              crop_id, item_barcode, author, title, cover_url, notes, user_selected, user_status,
              item_library_code, item_call_number, item_collection, item_type, item_status,
              catalog_author, catalog_title, item_category1, item_category2, item_category3,
              item_category4, item_category5, item_created_date, item_last_activity_date,
              item_legacy_total_charges, item_price, time_frame, average_annual_turnover,
              last_edited, deleted, isDirty, isSynced, isOnlyCopy, dataSource, openLibraryData,
             isbn_lookup_attempted, cover_lookup_attempted, checkout_history, title_checkout_history, author_checkout_history, title_presence, health_reason
             )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              cropId,
              serializedBook.item_barcode,
              serializedBook.author,
              serializedBook.title,
              serializedBook.cover_url,
              serializedBook.notes,
              serializedBook.user_selected,
              serializedBook.user_status,
              serializedBook.item_library_code,
              serializedBook.item_call_number,
              serializedBook.item_collection,
              serializedBook.item_type,
              serializedBook.item_status,
              serializedBook.catalog_author,
              serializedBook.catalog_title,
              serializedBook.item_category1,
              serializedBook.item_category2,
              serializedBook.item_category3,
              serializedBook.item_category4,
              serializedBook.item_category5,
              serializedBook.item_created_date,
              serializedBook.item_last_activity_date,
              serializedBook.item_legacy_total_charges,
              serializedBook.item_price,
              serializedBook.time_frame,
              serializedBook.average_annual_turnover,
              serializedBook.last_edited,
              serializedBook.deleted,
              serializedBook.isDirty, // Preserve — only markCropSynced clears this
              serializedBook.isSynced,
              serializedBook.isOnlyCopy,
              serializedBook.dataSource,
              serializedBook.openLibraryData,
              serializedBook.isbn_lookup_attempted,
              serializedBook.cover_lookup_attempted,
              serializedBook.checkout_history,
              serializedBook.title_checkout_history,
              serializedBook.author_checkout_history,
              serializedBook.title_presence,
              serializedBook.health_reason,
            ],
          );
          savedCount++;
        }

        await db.execAsync("COMMIT");

        const duration = performance.now() - startTime;
        console.log(
          `[SavedCropsStorage.saveDirtyBooks] ✓ Saved ${savedCount} dirty books for crop ${cropId} in ${duration.toFixed(2)}ms`,
        );

        return { savedCount, duration };
      } catch (error) {
        try {
          const db = await this.initializeDatabase();
          await db.execAsync("ROLLBACK");
        } catch (rollbackError) {
          console.error(
            `[SavedCropsStorage.saveDirtyBooks] Failed to rollback transaction:`,
            rollbackError,
          );
        }
        console.error(
          `[SavedCropsStorage.saveDirtyBooks] ✗ Failed to save dirty books for crop ${cropId}:`,
          error,
        );
        throw error;
      }
    });
  }

  // Crop operations
  static async saveCrop(
    crop: Crop,
    gardenId: string,
    dirtyBooksOnly: boolean = false,
  ): Promise<void> {
    if (isWeb) {
      return this.queueWebOperation(async () => {
        const db = await this.getWebDB();

        // Upsert crop metadata
        await db.put("crops", this.serializeCropForIDB(crop, gardenId));

        if (!dirtyBooksOnly) {
          // Full save: replace all books for this crop
          const tx = db.transaction("books", "readwrite");
          const existingBookKeys: any[] = await tx.store
            .index("cropId")
            .getAllKeys(crop.id);
          for (const key of existingBookKeys) {
            await tx.store.delete(key);
          }
          for (const book of crop.books || []) {
            await tx.store.put(this.serializeBookForIDB(book, crop.id));
          }
          await tx.done;
        } else {
          // Dirty-only save: upsert only dirty/deleted books
          const dirtyBooks = (crop.books || []).filter(
            (b) => b.isDirty || b.deleted,
          );
          if (dirtyBooks.length > 0) {
            const tx = db.transaction("books", "readwrite");
            for (const book of dirtyBooks) {
              await tx.store.put(this.serializeBookForIDB(book, crop.id));
            }
            await tx.done;
          }
        }

        console.log(
          `[SavedCropsStorage.saveCrop] Web (IDB): Saved crop ${crop.id} with ${crop.books?.length || 0} books to garden ${gardenId}`,
        );
      });
    }

    // Use operation queue to prevent concurrent transaction conflicts
    return this.queueOperation(async () => {
      const db = await this.initializeDatabase();

      try {
        // Consolidate image URL (prioritize local, fallback to remote)
        const imageUrl = crop.localImageUri || crop.remoteImageUrl || null;

        await db.execAsync("BEGIN TRANSACTION");

        // Insert or replace the crop with new column names
        await db.runAsync(
          `INSERT OR REPLACE INTO crops (crop_id, name, type, notes, notified_target, created_date, edited_date, image_url, deleted, garden_id, isDirty, isLocalOnly, imageNeedsUpload, searchParams, last_synced_at, tile_template, created_by, created_by_display_name, cultivation)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            crop.id,
            crop.name,
            normalizeCropType(crop.type),
            crop.notes ?? null,
            crop.notifiedTarget ?? null,
            crop.dateCreated || new Date().toISOString(),
            crop.lastEdited || new Date().toISOString(),
            imageUrl,
            crop.isDeleted ? 1 : 0,
            gardenId,
            crop.isDirty ? 1 : 0,
            crop.isLocalOnly ? 1 : 0,
            crop.imageNeedsUpload ? 1 : 0,
            this.serializeSearchParams(crop.searchParams),
            crop.lastSyncedAt || null,
            crop.tileTemplate ? JSON.stringify(crop.tileTemplate) : null,
            crop.createdBy || null,
            crop.createdByName || null,
            crop.cultivation ? JSON.stringify(crop.cultivation) : null,
          ],
        );

        if (dirtyBooksOnly) {
          // Differential update: Only save dirty books, no DELETE operation
          const dirtyBooks = (crop.books || []).filter(
            (b) => b.isDirty || b.deleted,
          );

          if (dirtyBooks.length === 0) {
            // no dirty books — nothing to write
          } else {
            for (const book of dirtyBooks) {
              const serializedBook = this.serializeBookData(book);

              await db.runAsync(
                `INSERT OR REPLACE INTO books (
                  crop_id, item_barcode, author, title, cover_url, notes, user_selected, user_status,
                  item_library_code, item_call_number, item_collection, item_type, item_status,
                  catalog_author, catalog_title, item_category1, item_category2, item_category3,
                  item_category4, item_category5, item_created_date, item_last_activity_date,
                  item_legacy_total_charges, item_price, time_frame, average_annual_turnover,
                  last_edited, deleted, isDirty, isSynced, isOnlyCopy, dataSource, openLibraryData,
                 isbn_lookup_attempted, cover_lookup_attempted, checkout_history, title_checkout_history, author_checkout_history, title_presence, health_reason
                 )
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                  crop.id,
                  serializedBook.item_barcode,
                  serializedBook.author,
                  serializedBook.title,
                  serializedBook.cover_url,
                  serializedBook.notes,
                  serializedBook.user_selected,
                  serializedBook.user_status,
                  serializedBook.item_library_code,
                  serializedBook.item_call_number,
                  serializedBook.item_collection,
                  serializedBook.item_type,
                  serializedBook.item_status,
                  serializedBook.catalog_author,
                  serializedBook.catalog_title,
                  serializedBook.item_category1,
                  serializedBook.item_category2,
                  serializedBook.item_category3,
                  serializedBook.item_category4,
                  serializedBook.item_category5,
                  serializedBook.item_created_date,
                  serializedBook.item_last_activity_date,
                  serializedBook.item_legacy_total_charges,
                  serializedBook.item_price,
                  serializedBook.time_frame,
                  serializedBook.average_annual_turnover,
                  serializedBook.last_edited,
                  serializedBook.deleted,
                  serializedBook.isDirty, // Preserve — only markCropSynced clears this
                  serializedBook.isSynced,
                  serializedBook.isOnlyCopy,
                  serializedBook.dataSource,
                  serializedBook.openLibraryData,
                  serializedBook.isbn_lookup_attempted,
                  serializedBook.cover_lookup_attempted,
                  serializedBook.checkout_history,
                  serializedBook.title_checkout_history,
                  serializedBook.author_checkout_history,
                  serializedBook.title_presence,
                  serializedBook.health_reason,
                ],
              );
            }
          }
        } else {
          // Full save: Clear existing books for this crop and insert all books
          await db.runAsync("DELETE FROM books WHERE crop_id = ?", [crop.id]);

          // Insert all books for this crop using flattened structure
          if (crop.books && crop.books.length > 0) {
            for (const book of crop.books) {
              const serializedBook = this.serializeBookData(book);

              await db.runAsync(
                `INSERT INTO books (
                  crop_id, item_barcode, author, title, cover_url, notes, user_selected, user_status,
                  item_library_code, item_call_number, item_collection, item_type, item_status,
                  catalog_author, catalog_title, item_category1, item_category2, item_category3,
                  item_category4, item_category5, item_created_date, item_last_activity_date,
                  item_legacy_total_charges, item_price, time_frame, average_annual_turnover,
                  last_edited, deleted, isDirty, isSynced, isOnlyCopy, dataSource, openLibraryData,
                 isbn_lookup_attempted, cover_lookup_attempted, checkout_history, title_checkout_history, author_checkout_history, title_presence, health_reason
                 )
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                  crop.id,
                  serializedBook.item_barcode,
                  serializedBook.author,
                  serializedBook.title,
                  serializedBook.cover_url,
                  serializedBook.notes,
                  serializedBook.user_selected,
                  serializedBook.user_status,
                  serializedBook.item_library_code,
                  serializedBook.item_call_number,
                  serializedBook.item_collection,
                  serializedBook.item_type,
                  serializedBook.item_status,
                  serializedBook.catalog_author,
                  serializedBook.catalog_title,
                  serializedBook.item_category1,
                  serializedBook.item_category2,
                  serializedBook.item_category3,
                  serializedBook.item_category4,
                  serializedBook.item_category5,
                  serializedBook.item_created_date,
                  serializedBook.item_last_activity_date,
                  serializedBook.item_legacy_total_charges,
                  serializedBook.item_price,
                  serializedBook.time_frame,
                  serializedBook.average_annual_turnover,
                  serializedBook.last_edited,
                  serializedBook.deleted,
                  serializedBook.isDirty,
                  serializedBook.isSynced,
                  serializedBook.isOnlyCopy,
                  serializedBook.dataSource,
                  serializedBook.openLibraryData,
                  serializedBook.isbn_lookup_attempted,
                  serializedBook.cover_lookup_attempted,
                  serializedBook.checkout_history,
                  serializedBook.title_checkout_history,
                  serializedBook.author_checkout_history,
                  serializedBook.title_presence,
                  serializedBook.health_reason,
                ],
              );
            }
          }
        }

        await db.execAsync("COMMIT");
      } catch (error) {
        try {
          const db = await this.initializeDatabase();
          await db.execAsync("ROLLBACK");
        } catch (rollbackError) {
          console.error(
            `[SavedCropsStorage.saveCrop] Failed to rollback transaction:`,
            rollbackError,
          );
        }
        console.error(
          `[SavedCropsStorage.saveCrop] ✗ Failed to save crop: ${crop.id} (${crop.name}):`,
          error,
        );
        throw error;
      }
    });
  }

  static async saveToStorage(crops: Crop[], gardenId: string): Promise<void> {
    console.log(
      `[SavedCropsStorage.saveToStorage] Starting bulk save for garden: ${gardenId}, total crops: ${crops.length}`,
    );

    if (isWeb) {
      return this.queueWebOperation(async () => {
        const db = await this.getWebDB();

        // Determine which crops to remove (in DB for this garden but absent from the new list)
        const existingCropRows: any[] = await db.getAllFromIndex(
          "crops",
          "gardenId",
          gardenId,
        );
        const newIds = new Set(crops.map((c) => c.id));
        for (const existing of existingCropRows) {
          if (!newIds.has(existing.id)) {
            await db.delete("crops", existing.id);
            const bkKeys: any[] = await db.getAllKeysFromIndex(
              "books",
              "cropId",
              existing.id,
            );
            if (bkKeys.length > 0) {
              const tx = db.transaction("books", "readwrite");
              for (const key of bkKeys) await tx.store.delete(key);
              await tx.done;
            }
          }
        }

        // Upsert all provided crops and their books
        for (const crop of crops) {
          await db.put("crops", this.serializeCropForIDB(crop, gardenId));
          const tx = db.transaction("books", "readwrite");
          const existingBkKeys: any[] = await tx.store
            .index("cropId")
            .getAllKeys(crop.id);
          for (const key of existingBkKeys) await tx.store.delete(key);
          for (const book of crop.books || []) {
            await tx.store.put(this.serializeBookForIDB(book, crop.id));
          }
          await tx.done;
        }

        console.log(
          `[SavedCropsStorage.saveToStorage] Web (IDB): Saved ${crops.length} crops to garden ${gardenId}`,
        );
      });
    }

    // Native: Use operation queue to prevent transaction conflicts
    return this.queueOperation(async () => {
      return this.saveToStorageDirect(crops, gardenId);
    });
  }

  // Direct save without queueing - used by saveToStorage
  private static async saveToStorageDirect(
    crops: Crop[],
    gardenId: string,
  ): Promise<void> {
    console.log(
      `[SavedCropsStorage.saveToStorageDirect] Starting direct save (bypassing queue)`,
    );

    if (isWeb) {
      console.log(
        `[SavedCropsStorage.saveToStorage] Using AsyncStorage for web platform, garden: ${gardenId}`,
      );
      return await this.saveToAsyncStorage(crops, gardenId);
    }

    const db = await this.initializeDatabase();

    console.log(
      `[SavedCropsStorage.saveToStorage] Database ready, starting transaction for ${crops.length} crops`,
    );

    try {
      // Use IMMEDIATE transaction to acquire write lock immediately
      await db.execAsync("BEGIN IMMEDIATE TRANSACTION");

      // Clear existing crops for this garden
      console.log(
        `[SavedCropsStorage.saveToStorage] Clearing existing data for garden: ${gardenId}`,
      );

      // First, explicitly delete all books for crops in this garden to avoid constraint issues
      const booksDeleteResult = await db.runAsync(
        "DELETE FROM books WHERE crop_id IN (SELECT crop_id FROM crops WHERE garden_id = ?)",
        [gardenId],
      );
      console.log(
        `[SavedCropsStorage.saveToStorage] Deleted ${booksDeleteResult.changes || 0} books`,
      );

      // Then delete the crops
      const cropsDeleteResult = await db.runAsync(
        "DELETE FROM crops WHERE garden_id = ?",
        [gardenId],
      );
      console.log(
        `[SavedCropsStorage.saveToStorage] Deleted ${cropsDeleteResult.changes || 0} crops`,
      );

      let savedCropsCount = 0;
      let savedBooksCount = 0;

      console.log(
        `[SavedCropsStorage.saveToStorage] Starting to process ${crops.length} crops...`,
      );

      // Insert crops and their books
      for (const crop of crops) {
        console.log(
          `[SavedCropsStorage.saveToStorage] Processing crop ${savedCropsCount + 1}/${crops.length}: ${crop.id} (${crop.name})`,
        );

        // Consolidate image URL
        const imageUrl = crop.localImageUri || crop.remoteImageUrl || null;

        await db.runAsync(
          `INSERT INTO crops (crop_id, name, type, notes, notified_target, created_date, edited_date, image_url, deleted, garden_id, isDirty, isLocalOnly, imageNeedsUpload, searchParams, last_synced_at, tile_template, created_by, created_by_display_name, cultivation)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            crop.id,
            crop.name,
            normalizeCropType(crop.type),
            crop.notes ?? null,
            crop.notifiedTarget ?? null,
            crop.dateCreated || new Date().toISOString(),
            crop.lastEdited || new Date().toISOString(),
            imageUrl,
            crop.isDeleted ? 1 : 0,
            gardenId,
            crop.isDirty ? 1 : 0,
            crop.isLocalOnly ? 1 : 0,
            crop.imageNeedsUpload ? 1 : 0,
            this.serializeSearchParams(crop.searchParams),
            crop.lastSyncedAt || null,
            crop.tileTemplate ? JSON.stringify(crop.tileTemplate) : null,
            crop.createdBy || null,
            crop.createdByName || null,
            crop.cultivation ? JSON.stringify(crop.cultivation) : null,
          ],
        );
        savedCropsCount++;

        console.log(
          `[SavedCropsStorage.saveToStorage] Crop ${crop.id} inserted, now processing ${crop.books?.length || 0} books...`,
        );

        // Insert books for this crop using flattened structure
        if (crop.books && crop.books.length > 0) {
          for (const book of crop.books) {
            const serializedBook = this.serializeBookData(book);

            await db.runAsync(
              `INSERT INTO books (
                crop_id, item_barcode, author, title, cover_url, notes, user_selected, user_status,
                item_library_code, item_call_number, item_collection, item_type, item_status,
                catalog_author, catalog_title, item_category1, item_category2, item_category3,
                item_category4, item_category5, item_created_date, item_last_activity_date,
                item_legacy_total_charges, item_price, time_frame, average_annual_turnover,
                last_edited, deleted, isDirty, isSynced, isOnlyCopy, dataSource, openLibraryData,
               isbn_lookup_attempted, cover_lookup_attempted, checkout_history, title_checkout_history, author_checkout_history, title_presence, health_reason
               )
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [
                crop.id,
                serializedBook.item_barcode,
                serializedBook.author,
                serializedBook.title,
                serializedBook.cover_url,
                serializedBook.notes,
                serializedBook.user_selected,
                serializedBook.user_status,
                serializedBook.item_library_code,
                serializedBook.item_call_number,
                serializedBook.item_collection,
                serializedBook.item_type,
                serializedBook.item_status,
                serializedBook.catalog_author,
                serializedBook.catalog_title,
                serializedBook.item_category1,
                serializedBook.item_category2,
                serializedBook.item_category3,
                serializedBook.item_category4,
                serializedBook.item_category5,
                serializedBook.item_created_date,
                serializedBook.item_last_activity_date,
                serializedBook.item_legacy_total_charges,
                serializedBook.item_price,
                serializedBook.time_frame,
                serializedBook.average_annual_turnover,
                serializedBook.last_edited,
                serializedBook.deleted,
                serializedBook.isDirty,
                serializedBook.isSynced,
                serializedBook.isOnlyCopy,
                serializedBook.dataSource,
                serializedBook.openLibraryData,
                serializedBook.isbn_lookup_attempted,
                serializedBook.cover_lookup_attempted,
                serializedBook.checkout_history,
                serializedBook.title_checkout_history,
                serializedBook.author_checkout_history,
                serializedBook.title_presence,
                serializedBook.health_reason,
              ],
            );
            savedBooksCount++;
          }
          console.log(
            `[SavedCropsStorage.saveToStorage] Saved ${crop.books.length} books for crop ${crop.id}`,
          );
        }
      }

      console.log(
        `[SavedCropsStorage.saveToStorage] All crops and books inserted, committing transaction...`,
      );

      await db.execAsync("COMMIT");
      console.log(
        `[SavedCropsStorage.saveToStorage] ✓ Successfully saved ${savedCropsCount} crops with ${savedBooksCount} total books to garden: ${gardenId}`,
      );
    } catch (error) {
      try {
        await db.execAsync("ROLLBACK");
      } catch (rollbackError) {
        console.error(
          `[SavedCropsStorage.saveToStorage] Failed to rollback bulk transaction:`,
          rollbackError,
        );
      }
      console.error(
        `[SavedCropsStorage.saveToStorageDirect] ✗ Transaction failed, rolled back:`,
        error,
      );
      throw error;
    }
  }

  /**
   * Load a single crop by ID from SQLite.
   *
   * Goes through queueOperation so it is always serialized behind any
   * in-progress saveCrop transaction.  This prevents the race condition
   * where loadCropById is called right after createAndLoadCrop and sees
   * 0 books because the INSERT loop hasn't committed yet.
   *
   * Only queries the one crop rather than every crop in the garden, so it
   * is also much faster for large gardens.
   *
   * @param cropId  The crop to load.
   * @param gardenId  When provided the query includes `AND garden_id = ?` so
   *   that the correct row is returned even when the same crop_id transiently
   *   exists in two gardens during a move (composite-PK schema v11+).
   *   Omit for legacy callers that don't have garden context; those receive
   *   the first matching row (LIMIT 1).
   */
  static async loadCropById(
    cropId: string,
    gardenId?: string,
  ): Promise<Crop | null> {
    if (isWeb) {
      return this.queueWebOperation(async () => {
        const db = await this.getWebDB();
        const cropRow = await db.get("crops", cropId);
        if (!cropRow) return null;
        const bookRows: any[] = await db.getAllFromIndex(
          "books",
          "cropId",
          cropId,
        );
        const books: Book[] = bookRows.map((r: any) =>
          this.deserializeBookData(r),
        );
        return this.deserializeCropFromIDB(cropRow, books);
      });
    }

    return this.queueOperation(async () => {
      const db = await this.initializeDatabase();

      const cropRows = gardenId
        ? await db.getAllAsync(
            "SELECT * FROM crops WHERE crop_id = ? AND garden_id = ?",
            [cropId, gardenId],
          )
        : await db.getAllAsync(
            "SELECT * FROM crops WHERE crop_id = ? LIMIT 1",
            [cropId],
          );

      if (cropRows.length === 0) return null;
      const cropRow = cropRows[0] as any;

      const bookRows = await db.getAllAsync(
        "SELECT * FROM books WHERE crop_id = ? ORDER BY item_barcode",
        [cropId],
      );

      const books = bookRows.map((r: any) => this.deserializeBookData(r));

      const imageUrl = cropRow.image_url || null;

      const crop: Crop = {
        id: cropRow.crop_id,
        name: cropRow.name,
        books,
        dateCreated: cropRow.created_date || new Date().toISOString(),
        type: normalizeCropType(cropRow.type),
        notes: cropRow.notes || undefined,
        notifiedTarget: cropRow.notified_target ?? undefined,
        localImageUri: imageUrl || undefined,
        remoteImageUrl: undefined,
        imageNeedsUpload: Boolean(cropRow.imageNeedsUpload),
        isDirty: Boolean(cropRow.isDirty),
        isLocalOnly: Boolean(cropRow.isLocalOnly),
        isDeleted: Boolean(cropRow.deleted),
        lastEdited: cropRow.edited_date || undefined,
        searchParams: this.deserializeSearchParams(cropRow.searchParams),
        tileTemplate: cropRow.tile_template
          ? JSON.parse(cropRow.tile_template)
          : undefined,
        cultivation: this.deserializeCultivation(cropRow.cultivation),
        createdBy: cropRow.created_by || undefined,
        createdByName: cropRow.created_by_display_name || undefined,
      };

      return crop;
    });
  }

  static async loadFromStorage(gardenId: string): Promise<Crop[]> {
    if (isWeb) {
      return this.queueWebOperation(async () => {
        const db = await this.getWebDB();
        const cropRows: any[] = await db.getAllFromIndex(
          "crops",
          "gardenId",
          gardenId,
        );
        const crops: Crop[] = [];
        for (const cropRow of cropRows) {
          const bookRows: any[] = await db.getAllFromIndex(
            "books",
            "cropId",
            cropRow.id,
          );
          const books: Book[] = bookRows.map((r: any) =>
            this.deserializeBookData(r),
          );
          crops.push(this.deserializeCropFromIDB(cropRow, books));
        }
        return crops;
      });
    }

    const db = await this.initializeDatabase();

    // Load crops for the garden (including deleted ones for sync tracking)
    const cropRows = await db.getAllAsync(
      "SELECT * FROM crops WHERE garden_id = ? ORDER BY name",
      [gardenId],
    );

    const crops: Crop[] = [];

    for (const cropRow of cropRows) {
      // Load books for this crop
      const bookRows = await db.getAllAsync(
        "SELECT * FROM books WHERE crop_id = ? ORDER BY item_barcode",
        [cropRow.crop_id],
      );

      const books = bookRows.map((bookRow: any) =>
        this.deserializeBookData(bookRow),
      );

      const crop: Crop = {
        id: cropRow.crop_id,
        name: cropRow.name,
        books: books,
        dateCreated: cropRow.created_date || new Date().toISOString(),
        type: normalizeCropType(cropRow.type),
        notes: cropRow.notes || undefined,
        notifiedTarget: cropRow.notified_target ?? undefined,
        // Map single image_url back to localImageUri for app compatibility
        localImageUri: cropRow.image_url || undefined,
        remoteImageUrl: undefined, // No longer stored separately
        imageNeedsUpload: Boolean(cropRow.imageNeedsUpload),
        isDirty: Boolean(cropRow.isDirty),
        isLocalOnly: Boolean(cropRow.isLocalOnly),
        isDeleted: Boolean(cropRow.deleted),
        lastEdited: cropRow.edited_date || undefined,
        lastSyncedAt: cropRow.last_synced_at || undefined,
        searchParams: this.deserializeSearchParams(cropRow.searchParams),
        tileTemplate: cropRow.tile_template
          ? JSON.parse(cropRow.tile_template)
          : undefined,
        cultivation: this.deserializeCultivation(cropRow.cultivation),
        createdBy: cropRow.created_by || undefined,
        createdByName: cropRow.created_by_display_name || undefined,
      };

      crops.push(crop);
    }

    return crops;
  }

  private static shouldPersistWebLocalImage(
    uri: string | null | undefined,
  ): boolean {
    if (!uri) {
      return false;
    }

    const lowerUri = uri.toLowerCase();
    if (lowerUri.startsWith("data:") || lowerUri.startsWith("blob:")) {
      return false;
    }

    return uri.length <= WEB_IMAGE_URI_MAX_LENGTH;
  }

  private static sanitizeCropForWebStorage(crop: Crop): Crop {
    if (this.shouldPersistWebLocalImage(crop.localImageUri)) {
      return crop;
    }

    if (!crop.localImageUri) {
      return crop;
    }

    return {
      ...crop,
      localImageUri: undefined,
      imageNeedsUpload: false,
    };
  }

  /**
   * Read an arbitrary key from app_metadata.
   * Returns null if not set or on web (web can use AsyncStorage separately).
   */
  static async getMetadata(key: string): Promise<string | null> {
    if (isWeb) {
      try {
        return await AsyncStorage.getItem(`app_meta_${key}`);
      } catch {
        return null;
      }
    }
    const db = await this.initializeDatabase();
    const row = await db.getFirstAsync(
      "SELECT value FROM app_metadata WHERE key = ?",
      [key],
    );
    return (row as any)?.value ?? null;
  }

  /**
   * Write an arbitrary key/value pair to app_metadata.
   */
  static async setMetadata(key: string, value: string): Promise<void> {
    if (isWeb) {
      try {
        await AsyncStorage.setItem(`app_meta_${key}`, value);
      } catch {
        // non-fatal
      }
      return;
    }
    const db = await this.initializeDatabase();
    await db.runAsync(
      "INSERT OR REPLACE INTO app_metadata (key, value) VALUES (?, ?)",
      [key, value],
    );
  }

  /**
   * One-time migration per garden: rewrite legacy crop type "shop" to
   * canonical "Acquisitions" and mark touched rows dirty for sync convergence.
   */
  static async migrateLegacyShopTypeToAcquisitions(
    gardenId: string,
  ): Promise<number> {
    const migrationKey = `crop_type_shop_to_acquisitions_v1:${gardenId}`;
    const alreadyMigrated = await this.getMetadata(migrationKey);
    if (alreadyMigrated === "done") {
      return 0;
    }

    const now = new Date().toISOString();
    let updatedCount = 0;

    if (isWeb) {
      updatedCount = await this.queueWebOperation(async () => {
        const db = await this.getWebDB();
        const cropRows: any[] = await db.getAllFromIndex(
          "crops",
          "gardenId",
          gardenId,
        );

        let touched = 0;
        const tx = db.transaction("crops", "readwrite");
        for (const row of cropRows) {
          if (!isLegacyShopCropType(row.type)) continue;
          await tx.store.put({
            ...row,
            type: ACQUISITIONS_CROP_TYPE,
            isDirty: true,
            lastEdited: now,
          });
          touched++;
        }
        await tx.done;
        return touched;
      });
    } else {
      updatedCount = await this.queueOperation(async () => {
        const db = await this.initializeDatabase();
        const countRow: any = await db.getFirstAsync(
          "SELECT COUNT(*) AS count FROM crops WHERE garden_id = ? AND LOWER(TRIM(type)) = 'shop'",
          [gardenId],
        );
        const count = Number(countRow?.count ?? 0);
        if (count > 0) {
          await db.runAsync(
            "UPDATE crops SET type = ?, isDirty = 1, edited_date = ? WHERE garden_id = ? AND LOWER(TRIM(type)) = 'shop'",
            [ACQUISITIONS_CROP_TYPE, now, gardenId],
          );
        }
        return count;
      });
    }

    await this.setMetadata(migrationKey, "done");
    return updatedCount;
  }

  /**
   * Load a lightweight crop index (no books) for a garden.
   * Significantly faster than loadFromStorage() on startup and garden switch
   * because it avoids reading all book rows.
   * Book counts are computed via a COUNT aggregate join.
   */
  static async loadCropIndexOnly(gardenId: string): Promise<CropIndexEntry[]> {
    if (isWeb) {
      return this.queueWebOperation(async () => {
        const db = await this.getWebDB();
        const cropRows: any[] = await db.getAllFromIndex(
          "crops",
          "gardenId",
          gardenId,
        );
        // Count active books per crop from IDB
        return Promise.all(
          cropRows.map(async (row) => {
            const bookRows: any[] = await db.getAllFromIndex(
              "books",
              "cropId",
              row.id,
            );
            const bookCount = bookRows.filter((b) => !b.deleted).length;
            return {
              id: row.id,
              name: row.name,
              notes: row.notes || undefined,
              notifiedTarget: row.notifiedTarget ?? undefined,
              type: normalizeCropType(row.type),
              bookCount,
              dateCreated: row.dateCreated,
              lastEdited: row.lastEdited || row.dateCreated,
              lastSyncedAt: row.lastSyncedAt || undefined,
              isDirty: row.isDirty || false,
              isLocalOnly: row.isLocalOnly || false,
              imageNeedsUpload: row.imageNeedsUpload || false,
              isDeleted: row.isDeleted || false,
              localImageUri: row.localImageUri || undefined,
              remoteImageUrl: row.remoteImageUrl || undefined,
              searchParams: row.searchParams || undefined,
              cultivation: row.cultivation ?? undefined,
              createdBy: row.createdBy || undefined,
              createdByName: row.createdByName || undefined,
            } as CropIndexEntry;
          }),
        );
      });
    }

    const db = await this.initializeDatabase();
    const rows: any[] = await db.getAllAsync(
      `SELECT
        c.crop_id, c.name, c.type, c.notes, c.notified_target, c.created_date, c.edited_date,
         c.last_synced_at, c.isDirty, c.isLocalOnly, c.imageNeedsUpload,
         c.deleted, c.image_url, c.searchParams, c.cultivation, c.created_by, c.created_by_display_name,
         COUNT(CASE WHEN (b.deleted = 0 OR b.deleted IS NULL) THEN 1 END) AS book_count
       FROM crops c
       LEFT JOIN books b ON c.crop_id = b.crop_id
       WHERE c.garden_id = ?
       GROUP BY c.crop_id
       ORDER BY c.name`,
      [gardenId],
    );

    return rows.map(
      (row) =>
        ({
          id: row.crop_id,
          name: row.name,
          notes: row.notes || undefined,
          notifiedTarget: row.notified_target ?? undefined,
          type: normalizeCropType(row.type),
          bookCount: row.book_count ?? 0,
          dateCreated: row.created_date,
          lastEdited: row.edited_date || row.created_date,
          lastSyncedAt: row.last_synced_at || undefined,
          isDirty: Boolean(row.isDirty),
          isLocalOnly: Boolean(row.isLocalOnly),
          imageNeedsUpload: Boolean(row.imageNeedsUpload),
          isDeleted: Boolean(row.deleted),
          localImageUri: row.image_url || undefined,
          searchParams: this.deserializeSearchParams(row.searchParams),
          cultivation: this.deserializeCultivation(row.cultivation),
          createdBy: row.created_by || undefined,
          createdByName: row.created_by_display_name || undefined,
        }) as CropIndexEntry,
    );
  }

  // App metadata operations
  static async saveDocumentId(documentId: string): Promise<void> {
    if (isWeb) {
      const db = await this.getWebDB();
      await db.put("metadata", { key: "documentId", value: documentId });
      return;
    }

    const db = await this.initializeDatabase();
    await db.runAsync(
      "INSERT OR REPLACE INTO app_metadata (key, value) VALUES (?, ?)",
      ["active_document_id", documentId],
    );
  }

  static async loadDocumentId(): Promise<string | null> {
    if (isWeb) {
      try {
        const db = await this.getWebDB();
        const row = await db.get("metadata", "documentId");
        return row?.value || null;
      } catch (error) {
        console.error("Error loading document ID:", error);
        return null;
      }
    }

    const db = await this.initializeDatabase();
    const result = await db.getFirstAsync(
      "SELECT value FROM app_metadata WHERE key = ?",
      ["active_document_id"],
    );

    return result?.value || null;
  }

  // Fallback methods for web platform using existing AsyncStorage approach
  private static async saveToAsyncStorage(
    crops: Crop[],
    documentId: string,
  ): Promise<void> {
    try {
      const sanitizedCrops = crops.map((crop) =>
        this.sanitizeCropForWebStorage(crop),
      );
      const dataString = JSON.stringify(sanitizedCrops);
      const chunks = [];

      for (let i = 0; i < dataString.length; i += CHUNK_SIZE) {
        chunks.push(dataString.slice(i, i + CHUNK_SIZE));
      }

      const storageKey = `${STORAGE_KEY_PREFIX}${documentId}`;

      await this.cleanupExistingChunks(storageKey);
      await AsyncStorage.setItem(
        `${storageKey}_chunks`,
        chunks.length.toString(),
      );

      for (let i = 0; i < chunks.length; i++) {
        await AsyncStorage.setItem(`${storageKey}_chunk_${i}`, chunks[i]);
      }

      console.log(
        `Successfully saved ${chunks.length} chunks for garden ${documentId}`,
      );
    } catch (error) {
      console.error("Error saving to AsyncStorage:", error);
      throw error;
    }
  }

  private static async loadFromAsyncStorage(
    documentId: string,
  ): Promise<Crop[]> {
    try {
      const storageKey = `${STORAGE_KEY_PREFIX}${documentId}`;
      const chunkCountStr = await AsyncStorage.getItem(`${storageKey}_chunks`);

      if (chunkCountStr) {
        const chunkCount = parseInt(chunkCountStr, 10);
        let dataString = "";

        for (let i = 0; i < chunkCount; i++) {
          const chunk = await AsyncStorage.getItem(`${storageKey}_chunk_${i}`);
          if (chunk) {
            dataString += chunk;
          }
        }

        if (dataString) {
          return JSON.parse(dataString);
        }
      }

      return [];
    } catch (error) {
      console.error("Error loading from AsyncStorage:", error);
      return [];
    }
  }

  private static async cleanupExistingChunks(
    storageKey: string,
  ): Promise<void> {
    try {
      const chunkCountStr = await AsyncStorage.getItem(`${storageKey}_chunks`);
      if (chunkCountStr) {
        const chunkCount = parseInt(chunkCountStr, 10);
        for (let i = 0; i < chunkCount; i++) {
          await AsyncStorage.removeItem(`${storageKey}_chunk_${i}`);
        }
      }
    } catch (error) {
      console.warn("Error cleaning up existing chunks:", error);
    }
  }

  // Method to permanently delete a crop and its books from storage.
  // When gardenId is provided the deletion is scoped to that garden only
  // (uses the composite PK). When omitted all rows for that crop_id are
  // removed — only safe for a full-garden wipe where the garden is also
  // being deleted from storage.
  static async hardDeleteCrop(
    cropId: string,
    gardenId?: string,
  ): Promise<void> {
    if (isWeb) {
      return this.queueWebOperation(async () => {
        const db = await this.getWebDB();
        await db.delete("crops", cropId);
        const bookKeys: any[] = await db.getAllKeysFromIndex(
          "books",
          "cropId",
          cropId,
        );
        if (bookKeys.length > 0) {
          const tx = db.transaction("books", "readwrite");
          for (const key of bookKeys) await tx.store.delete(key);
          await tx.done;
        }
        console.log(
          `[SavedCropsStorage.hardDeleteCrop] ✓ Web (IDB): Permanently deleted crop ${cropId}`,
        );
      });
    }

    // Use operation queue to prevent concurrent transaction conflicts
    return this.queueOperation(async () => {
      const db = await this.initializeDatabase();

      try {
        console.log(
          `[SavedCropsStorage.hardDeleteCrop] Deleting crop permanently: ${cropId}${gardenId ? ` (garden: ${gardenId})` : " (all gardens)"}`,
        );

        await db.execAsync("BEGIN TRANSACTION");

        if (gardenId) {
          // Scoped deletion — only removes the row for this (crop, garden) pair.
          // Books are keyed only by crop_id so we still remove all books; callers
          // that use the scoped path (full-garden wipe) are deleting every crop in
          // the garden anyway.
          await db.runAsync("DELETE FROM books WHERE crop_id = ?", [cropId]);
          await db.runAsync(
            "DELETE FROM crops WHERE crop_id = ? AND garden_id = ?",
            [cropId, gardenId],
          );
        } else {
          // Unscoped — removes ALL rows for this crop_id across every garden.
          // Only safe when the calling context guarantees that is the intent
          // (e.g. legacy SavedCropsReducer paths that pre-date the composite PK).
          await db.runAsync("DELETE FROM books WHERE crop_id = ?", [cropId]);
          await db.runAsync("DELETE FROM crops WHERE crop_id = ?", [cropId]);
        }

        await db.execAsync("COMMIT");
        console.log(
          `[SavedCropsStorage.hardDeleteCrop] ✓ Successfully permanently deleted crop: ${cropId}`,
        );
      } catch (error) {
        try {
          const db = await this.initializeDatabase();
          await db.execAsync("ROLLBACK");
        } catch (rollbackError) {
          console.error(
            `[SavedCropsStorage.hardDeleteCrop] Failed to rollback transaction:`,
            rollbackError,
          );
        }
        console.error(
          `[SavedCropsStorage.hardDeleteCrop] ✗ Error permanently deleting crop: ${cropId}:`,
          error,
        );
        throw error;
      }
    });
  }

  // Method to permanently delete multiple crops in a single transaction.
  // When gardenId is provided the deletion is scoped to that garden only.
  static async hardDeleteCrops(
    cropIds: string[],
    gardenId?: string,
  ): Promise<void> {
    if (cropIds.length === 0) return;

    console.log(
      `[SavedCropsStorage.hardDeleteCrops] Deleting ${cropIds.length} crops in batch${gardenId ? ` (garden: ${gardenId})` : ""}`,
    );

    if (isWeb) {
      return this.queueWebOperation(async () => {
        const db = await this.getWebDB();
        for (const cId of cropIds) {
          await db.delete("crops", cId);
          const bookKeys: any[] = await db.getAllKeysFromIndex(
            "books",
            "cropId",
            cId,
          );
          if (bookKeys.length > 0) {
            const tx = db.transaction("books", "readwrite");
            for (const key of bookKeys) await tx.store.delete(key);
            await tx.done;
          }
        }
        console.log(
          `[SavedCropsStorage.hardDeleteCrops] ✓ Web (IDB): Permanently deleted ${cropIds.length} crops`,
        );
      });
    }

    // Use operation queue to prevent concurrent transaction conflicts
    return this.queueOperation(async () => {
      const db = await this.initializeDatabase();

      try {
        await db.execAsync("BEGIN TRANSACTION");

        console.log(
          `[SavedCropsStorage.hardDeleteCrops] Starting batch deletion of ${cropIds.length} crops`,
        );

        // Delete all books and crops in a single transaction
        for (const cropId of cropIds) {
          await db.runAsync("DELETE FROM books WHERE crop_id = ?", [cropId]);
          if (gardenId) {
            await db.runAsync(
              "DELETE FROM crops WHERE crop_id = ? AND garden_id = ?",
              [cropId, gardenId],
            );
          } else {
            await db.runAsync("DELETE FROM crops WHERE crop_id = ?", [cropId]);
          }
        }

        await db.execAsync("COMMIT");

        console.log(
          `[SavedCropsStorage.hardDeleteCrops] ✓ Successfully deleted ${cropIds.length} crops`,
        );
      } catch (error) {
        try {
          const db = await this.initializeDatabase();
          await db.execAsync("ROLLBACK");
        } catch (rollbackError) {
          console.error(
            `[SavedCropsStorage.hardDeleteCrops] Failed to rollback transaction:`,
            rollbackError,
          );
        }
        console.error(
          `[SavedCropsStorage.hardDeleteCrops] ✗ Error during batch deletion:`,
          error,
        );
        throw error;
      }
    });
  }

  // Method to clear all storage data
  // ── Cultivation CRUD ──────────────────────────────────────────────────────

  /**
   * Targeted in-place update of a single crop's mutable flags (isDeleted, isDirty).
   * Avoids the expensive load-entire-garden + re-save pattern used in softDelete/restore.
   */
  static async updateCropFlags(
    cropId: string,
    gardenId: string,
    flags: { isDeleted?: boolean; isDirty?: boolean; lastEdited?: string },
  ): Promise<void> {
    const now = flags.lastEdited ?? new Date().toISOString();
    if (isWeb) {
      return this.queueWebOperation(async () => {
        const db = await this.getWebDB();
        const row = await db.get("crops", cropId);
        if (!row) {
          console.warn(
            `[SavedCropsStorage.updateCropFlags] Crop ${cropId} not found in IDB`,
          );
          return;
        }
        await db.put("crops", {
          ...row,
          ...(flags.isDeleted !== undefined && { isDeleted: flags.isDeleted }),
          ...(flags.isDirty !== undefined && { isDirty: flags.isDirty }),
          lastEdited: now,
        });
      });
    }

    const db = await this.initializeDatabase();
    const setParts: string[] = [];
    const params: any[] = [];
    if (flags.isDeleted !== undefined) {
      setParts.push("deleted = ?");
      params.push(flags.isDeleted ? 1 : 0);
    }
    if (flags.isDirty !== undefined) {
      setParts.push("isDirty = ?");
      params.push(flags.isDirty ? 1 : 0);
    }
    if (setParts.length === 0 && flags.lastEdited === undefined) return;
    setParts.push("edited_date = ?");
    params.push(now);
    params.push(cropId);
    params.push(gardenId);
    await db.runAsync(
      `UPDATE crops SET ${setParts.join(", ")} WHERE crop_id = ? AND garden_id = ?`,
      params,
    );
  }

  /**
   * Load all non-deleted cultivations for a garden.
   */
  static async loadCultivations(gardenId: string): Promise<SavedCultivation[]> {
    if (isWeb) {
      return this.queueWebOperation(async () => {
        const db = await this.getWebDB();
        const rows: any[] = await db.getAllFromIndex(
          "cultivations",
          "gardenId",
          gardenId,
        );
        return rows
          .filter((r) => !r.deleted)
          .map((r) => r.data as SavedCultivation);
      });
    }

    const db = await this.initializeDatabase();
    const rows: any[] = await db.getAllAsync(
      "SELECT data FROM cultivations WHERE garden_id = ? AND deleted = 0 ORDER BY edited_date DESC",
      [gardenId],
    );
    return rows.map((r) => JSON.parse(r.data) as SavedCultivation);
  }

  /**
   * Insert or replace a cultivation for a garden.
   */
  static async upsertCultivation(
    gardenId: string,
    cultivation: SavedCultivation,
  ): Promise<void> {
    if (isWeb) {
      return this.queueWebOperation(async () => {
        const db = await this.getWebDB();
        await db.put("cultivations", {
          id: cultivation.id,
          gardenId,
          deleted: cultivation.deleted ? 1 : 0,
          data: cultivation,
        });
      });
    }

    const db = await this.initializeDatabase();
    await db.runAsync(
      `INSERT OR REPLACE INTO cultivations (cultivation_id, garden_id, data, edited_date, deleted)
       VALUES (?, ?, ?, ?, ?)`,
      [
        cultivation.id,
        gardenId,
        JSON.stringify(cultivation),
        cultivation.editedAt ?? new Date().toISOString(),
        cultivation.deleted ? 1 : 0,
      ],
    );
  }

  /**
   * Soft-delete a cultivation by id.
   */
  static async softDeleteCultivation(cultivationId: string): Promise<void> {
    if (isWeb) {
      return this.queueWebOperation(async () => {
        const db = await this.getWebDB();
        const row = await db.get("cultivations", cultivationId);
        if (row) {
          const now = new Date().toISOString();
          await db.put("cultivations", {
            ...row,
            deleted: 1,
            data: { ...row.data, deleted: true, editedAt: now },
          });
        }
      });
    }

    const db = await this.initializeDatabase();
    const now = new Date().toISOString();
    await db.runAsync(
      "UPDATE cultivations SET deleted = 1, edited_date = ? WHERE cultivation_id = ?",
      [now, cultivationId],
    );
  }

  // ── Tile Template CRUD ────────────────────────────────────────────────────

  /**
   * Load all non-deleted tile templates for a garden.
   */
  static async loadTileTemplates(
    gardenId: string,
  ): Promise<
    import("../SocialTileScreen/utils/textTileUtils").SocialTileTemplate[]
  > {
    if (isWeb) {
      return this.queueWebOperation(async () => {
        const db = await this.getWebDB();
        const rows: any[] = await db.getAllFromIndex(
          "tileTemplates",
          "gardenId",
          gardenId,
        );
        return rows
          .filter((r) => !r.deleted)
          .map(
            (r) =>
              r.data as import("../SocialTileScreen/utils/textTileUtils").SocialTileTemplate,
          );
      });
    }

    const db = await this.initializeDatabase();
    const rows: any[] = await db.getAllAsync(
      "SELECT data FROM tile_templates WHERE garden_id = ? AND deleted = 0 ORDER BY edited_date DESC",
      [gardenId],
    );
    return rows.map(
      (r) =>
        JSON.parse(
          r.data,
        ) as import("../SocialTileScreen/utils/textTileUtils").SocialTileTemplate,
    );
  }

  /**
   * Insert or replace a tile template for a garden.
   */
  static async upsertTileTemplate(
    gardenId: string,
    template: import("../SocialTileScreen/utils/textTileUtils").SocialTileTemplate,
  ): Promise<void> {
    if (isWeb) {
      return this.queueWebOperation(async () => {
        const db = await this.getWebDB();
        await db.put("tileTemplates", {
          id: template.id,
          gardenId,
          deleted: template.deleted ? 1 : 0,
          data: template,
        });
      });
    }

    const db = await this.initializeDatabase();
    await db.runAsync(
      `INSERT OR REPLACE INTO tile_templates (template_id, garden_id, data, edited_date, deleted)
       VALUES (?, ?, ?, ?, ?)`,
      [
        template.id,
        gardenId,
        JSON.stringify(template),
        template.editedAt ?? new Date().toISOString(),
        template.deleted ? 1 : 0,
      ],
    );
  }

  /**
   * Soft-delete a tile template by id.
   */
  static async softDeleteTileTemplate(templateId: string): Promise<void> {
    if (isWeb) {
      return this.queueWebOperation(async () => {
        const db = await this.getWebDB();
        const row = await db.get("tileTemplates", templateId);
        if (row) {
          const now = new Date().toISOString();
          await db.put("tileTemplates", {
            ...row,
            deleted: 1,
            data: { ...row.data, deleted: true, editedAt: now },
          });
        }
      });
    }

    const db = await this.initializeDatabase();
    const now = new Date().toISOString();
    await db.runAsync(
      "UPDATE tile_templates SET deleted = 1, edited_date = ? WHERE template_id = ?",
      [now, templateId],
    );
  }

  // ─────────────────────────────────────────────────────────────────────────

  static async clearAllData(): Promise<void> {
    if (isWeb) {
      // Clear IndexedDB
      try {
        const db = await this.getWebDB();
        await db.clear("crops");
        await db.clear("books");
        await db.clear("gardens");
        await db.clear("cultivations");
        await db.clear("tileTemplates");
        await db.clear("metadata");
      } catch (error) {
        console.error("Error clearing IndexedDB:", error);
      }
      // Also remove any remaining AsyncStorage keys (migration flag etc.)
      try {
        const keys = await AsyncStorage.getAllKeys();
        const toRemove = keys.filter(
          (key) =>
            key.startsWith(STORAGE_KEY_PREFIX) ||
            key.startsWith("app_meta_") ||
            key === DOCUMENT_ID_STORAGE_KEY ||
            key === GARDENS_STORAGE_KEY ||
            key === "library-lookup-idb-migrated",
        );
        if (toRemove.length > 0) {
          await AsyncStorage.multiRemove(toRemove);
        }
      } catch (error) {
        console.error("Error clearing AsyncStorage:", error);
      }
      return;
    }

    const db = await this.initializeDatabase();
    await db.execAsync("DELETE FROM books");
    await db.execAsync("DELETE FROM crops");
    await db.execAsync("DELETE FROM cultivations");
    await db.execAsync("DELETE FROM tile_templates");
    await db.execAsync("DELETE FROM gardens");
    await db.execAsync("DELETE FROM app_metadata");
  }
}

// For backward compatibility, export as SavedCropsStorage
export { SavedCropsSQLiteStorage as SavedCropsStorage };
