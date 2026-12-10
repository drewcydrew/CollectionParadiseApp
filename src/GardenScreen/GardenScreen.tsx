import React, { useState, useEffect, useRef } from "react";
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  Alert,
  Platform,
  useWindowDimensions,
} from "react-native";
import DatabaseActionsPanel from "./DatabaseActionsPanel";
import FirebaseOperationsPanel from "./FirebaseOperationsPanel";
import GardenEditModal from "./GardenEditModal";
import GardenSelectorModal from "./GardenSelectorModal";
import CropList from "./CropList";
import UnifiedSyncModal from "./UnifiedSyncModal";
import { useTheme } from "../context/ThemeContext";
import OnboardingTooltip from "../components/OnboardingTooltip";
import { useOnboarding } from "../hooks/useOnboarding";
import { useUser } from "../context/UserContext";
import { useSavedCrops } from "../context/SavedCrops";
import { SavedCropsStorage } from "../context/SavedCropsStorage";
import { useGarden } from "../context/garden/GardenContext";
import { useCrop } from "../context/crop/CropContext";
import { cropToIndexEntry } from "../context/garden/GardenTypes";
import { uploadCropImageToCloud } from "../utils/uploadCropImage";
import BatchMergeModal from "./BatchMergeModal";
import UserAccountModal from "../SettingsScreen/UserAccountModal";
import ShareCropModal from "./ShareCropModal";
import { lightColours } from "../styles/colours";
import Button, { IconButton } from "../components/Button";
import { useSettings } from "../context/EndpointSettings";
import { Crop, Book, Garden } from "../types/types";
import { fetchGardensFromDatabase } from "../api/gardens";
import { transferCropsRemote } from "../api/cropTransfer";
import { CombinedGarden, combineGardens } from "../utils/combineGardens";
import { updateFirebaseInstances } from "../api/firebase/FirebaseService";
import {
  mapDatabaseCropToCropType,
  compareCropDates,
  mergeBooksByLastEdited,
} from "../api/cropdata";
import {
  fetchGardenSync,
  pushGardenSync,
  buildGardenSyncUploadPayload,
  mapGardenSyncCropToType,
} from "../api/gardendata";
import { mapDatabaseCultivationToSavedCultivation } from "../api/cultivationdata";
import { mapRecordToSocialTileTemplate } from "../api/tileTemplateData";

const GardenScreen = () => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);
  const { width, height } = useWindowDimensions();

  const { showTooltip: showGardenTooltip, markSeen: markGardenSeen } =
    useOnboarding("garden");

  const { user } = useUser();
  const [accountModalVisible, setAccountModalVisible] = useState(false);
  const isLandscape = width > height;

  // Get Firebase config from settings
  const { firebaseConfig, serverlessUrl } = useSettings();

  // ── Legacy SavedCrops usage — intentional carve-out ────────────────────────
  // Only `verifyGardenPassword` is still sourced from SavedCrops.
  // It is a Firebase-only feature (password-protected gardens) with no equivalent
  // in GardenContext or CropContext; porting it is out of scope until Firebase
  // auth is fully retired.  Do NOT add new usages of useSavedCrops here.
  const { verifyGardenPassword } = useSavedCrops();

  // Garden / crop index context
  const {
    gardens,
    activeGardenId,
    activeGarden,
    activeCropIndex,
    softDeleteCrop,
    renameGarden,
    deleteGarden,
    updateGarden,
    setGardenVisibility,
    markGardenSynced,
    refreshCropIndex,
    upsertCropEntry,
    removeCropEntry,
    moveCrop,
    copyCrop,
    mergeCultivations,
    mergeTileTemplates,
    storageError,
    clearStorageError,
    initGardens,
    isLoading: isGardenContextLoading,
  } = useGarden();

  const {
    crop: loadedCrop,
    createAndLoadCrop,
    unloadCrop,
    markCropSynced,
    loadCrop,
  } = useCrop();

  // Derived convenience values
  const documentId = activeGardenId ?? "";
  const collectionName = activeGarden?.name ?? documentId;
  const collectionDisplayNames = Object.fromEntries(
    gardens.map((g) => [g.id, g.name]),
  );

  // Selection state management
  const [selectedCropIds, setSelectedCropIds] = useState<Set<string>>(
    new Set(),
  );
  const [isSelectionMode, setIsSelectionMode] = useState(false);

  // Merge modal state
  const [isMergeModalVisible, setIsMergeModalVisible] = useState(false);

  // Move modal state
  const [isMoveModalVisible, setIsMoveModalVisible] = useState(false);
  const [selectedTargetGarden, setSelectedTargetGarden] = useState("");
  const [shareMode, setShareMode] = useState<"copy" | "move">("move");

  // Combined gardens state for ShareCropModal (local + remote)
  const [combinedGardens, setCombinedGardens] = useState<CombinedGarden[]>([]);
  const [isLoadingGardens, setIsLoadingGardens] = useState(false);

  // Garden selector modal state
  const [gardenSelectorVisible, setGardenSelectorVisible] = useState(false);

  // Garden edit modal state
  const [editModalVisible, setEditModalVisible] = useState(false);

  // Unified sync modal state
  const [unifiedSyncModalOpen, setUnifiedSyncModalOpen] = useState(false);
  const [unifiedSyncDisplayPhase, setUnifiedSyncDisplayPhase] = useState<
    "progress" | "result"
  >("progress");
  const [syncResultDetails, setSyncResultDetails] = useState<{
    type: "upload" | "download" | "sync";
    success: boolean;
    successfulCrops: number;
    skippedCrops: number;
    failedCrops: number;
    totalBooksInserted: number;
    totalBooksUpdated: number;
    totalBooksDeleted: number;
    cropResults: Array<{
      name: string;
      operation: string;
      isDeleted: boolean;
      // Metadata changes with before/after values
      metadataChanges?: {
        name?: { from: string; to: string };
        type?: { from: string; to: string };
        image?: { from: string | undefined; to: string | undefined };
      };
      // Specific books affected
      booksAdded?: Array<{ title: string; barcode?: string }>;
      booksUpdated?: Array<{ title: string; barcode?: string }>;
      booksDeleted?: Array<{ title: string; barcode?: string }>;
      booksSkipped?: Array<{ title: string; barcode?: string }>;
      // Local changes (books pulled down from server into local storage)
      localBookChanges: {
        added: number;
        updated: number;
        deleted: number;
        skipped?: number;
      };
      // Database changes (books pushed up to remote database)
      databaseBookChanges: {
        added: number;
        updated: number;
        deleted: number;
      };
      // Legacy fields for backward compatibility
      inserted: number;
      updated: number;
      deleted: number;
    }>;
    unchangedCrops: string[]; // Array of unchanged crop names
    newlyCreatedCrops: string[]; // Crops created in this sync
    deletedCrops: string[]; // Crops deleted in this sync
    errors: string[];
    // For download
    newCount?: number;
    updatedCount?: number;
    existingCount?: number;
    deletedCount?: number;
    // For combined sync
    downloadResult?: any;
    uploadResult?: any;
    // Garden sync stats
    gardensDownloaded?: number;
    gardensUploaded?: number;
    gardensUpdated?: number;
    gardensDeleted?: number;
    gardenConflicts?: number;
    gardenResults?: Array<{
      name: string;
      operation: "updated" | "created" | "deleted" | "synced";
      metadataChanges?: {
        name?: { from: string | undefined; to: string | undefined };
        lastModified?: { from: string | undefined; to: string | undefined };
      };
    }>;
    // Phase-specific crop results for combined sync view
    downloadCropResults?: Array<{
      name: string;
      operation: string;
      isDeleted: boolean;
      metadataChanges?: {
        name?: { from: string; to: string };
        type?: { from: string; to: string };
        image?: { from: string | undefined; to: string | undefined };
      };
      booksAdded?: Array<{ title: string; barcode?: string }>;
      booksUpdated?: Array<{ title: string; barcode?: string }>;
      booksDeleted?: Array<{ title: string; barcode?: string }>;
      localBookChanges: {
        added: number;
        updated: number;
        deleted: number;
        skipped?: number;
      };
      databaseBookChanges: { added: number; updated: number; deleted: number };
      inserted: number;
      updated: number;
      deleted: number;
    }>;
    uploadCropResults?: Array<{
      name: string;
      operation: string;
      isDeleted: boolean;
      metadataChanges?: {
        name?: { from: string; to: string };
        type?: { from: string; to: string };
        image?: { from: string | undefined; to: string | undefined };
      };
      booksAdded?: Array<{ title: string; barcode?: string }>;
      booksUpdated?: Array<{ title: string; barcode?: string }>;
      booksDeleted?: Array<{ title: string; barcode?: string }>;
      localBookChanges: {
        added: number;
        updated: number;
        deleted: number;
        skipped?: number;
      };
      databaseBookChanges: { added: number; updated: number; deleted: number };
      inserted: number;
      updated: number;
      deleted: number;
    }>;
    downloadPhase?: {
      newCrops: number;
      updatedCrops: number;
      deletedCrops: number;
      booksAdded: number;
      booksUpdated: number;
      booksDeleted: number;
    };
    uploadPhase?: {
      newCrops: number;
      updatedCrops: number;
      deletedCrops: number;
      booksInserted: number;
      booksUpdated: number;
      booksDeleted: number;
    };
  } | null>(null);

  // TEST ONLY: Bulk upload to database state
  const [isBulkUploading, setIsBulkUploading] = useState(false);
  const [bulkUploadProgress, setBulkUploadProgress] = useState({
    current: 0,
    total: 0,
  });
  const [uploadStatusText, setUploadStatusText] = useState<string>("");

  // TEST ONLY: Bulk download from database state
  const [isBulkDownloading, setIsBulkDownloading] = useState(false);
  const [bulkDownloadProgress, setBulkDownloadProgress] = useState({
    current: 0,
    total: 0,
  });

  // Active sync phase — drives the progress modal
  const [syncPhase, setSyncPhase] = useState<
    "downloading" | "uploading" | null
  >(null);

  // Auto-sync error banner state
  const [autoSyncError, setAutoSyncError] = useState<string | null>(null);

  // Tracks whether the initial mount sync has fired
  const hasAutoSyncedRef = useRef(false);
  // Records the last known garden ID to detect real switches vs re-renders
  const prevActiveGardenIdRef = useRef<string | null>(null);

  // Initialize Firebase instances when component mounts or config changes
  useEffect(() => {
    updateFirebaseInstances(firebaseConfig);
  }, [firebaseConfig]);

  // Auto-sync: download on first mount and whenever the active garden changes
  useEffect(() => {
    if (!serverlessUrl || !activeGardenId) {
      prevActiveGardenIdRef.current = activeGardenId;
      return;
    }

    const isFirstMount = !hasAutoSyncedRef.current;
    const isGardenChange =
      prevActiveGardenIdRef.current !== null &&
      prevActiveGardenIdRef.current !== activeGardenId;

    prevActiveGardenIdRef.current = activeGardenId;
    hasAutoSyncedRef.current = true;

    if (!isFirstMount && !isGardenChange) return;

    // Snapshot isBulkDownloading at effect time — intentionally omitted from deps
    // to avoid re-triggering the effect when the downloading flag changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    if (isBulkDownloading) return;

    handleBulkDownloadAllCrops(true, true)
      .then(() => setAutoSyncError(null))
      .catch(() =>
        setAutoSyncError("Auto-sync failed. Tap the sync button to retry."),
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeGardenId, serverlessUrl]);

  const isBarcodedBook = (book: Book) => {
    const barcode = book.humeLibraryData?.item_barcode || "";
    return barcode.trim().length > 0;
  };

  const getLocalSyncCounts = (beforeBooks: Book[], afterBooks: Book[]) => {
    const beforeMap = new Map<string, Book>();
    const afterMap = new Map<string, Book>();

    beforeBooks.forEach((book) => {
      const barcode = book.humeLibraryData?.item_barcode || "";
      if (barcode.trim().length > 0) {
        beforeMap.set(barcode, book);
      }
    });

    afterBooks.forEach((book) => {
      const barcode = book.humeLibraryData?.item_barcode || "";
      if (barcode.trim().length > 0) {
        afterMap.set(barcode, book);
      }
    });

    let added = 0;
    let updated = 0;
    let deleted = 0;

    afterMap.forEach((afterBook, barcode) => {
      const beforeBook = beforeMap.get(barcode);
      if (!beforeBook) {
        // New book added
        if (afterBook.deleted) {
          // Book is newly added but already marked deleted - don't count as added
          return;
        }
        added += 1;
        return;
      }

      // Check for soft deletion (book was not deleted before, but is now)
      const wasDeleted = beforeBook.deleted === true;
      const isNowDeleted = afterBook.deleted === true;

      if (!wasDeleted && isNowDeleted) {
        deleted += 1;
        return;
      }

      const beforeEdited = beforeBook.lastEdited || "";
      const afterEdited = afterBook.lastEdited || "";
      if (beforeEdited !== afterEdited) {
        updated += 1;
      }
    });

    beforeMap.forEach((beforeBook, barcode) => {
      if (!afterMap.has(barcode)) {
        // Book was completely removed from the array
        deleted += 1;
      }
    });

    // Handle unbarcoded books - compare only active (non-deleted) counts
    const beforeUnbarcoded = beforeBooks.filter(
      (book) => !isBarcodedBook(book) && !book.deleted,
    );
    const afterUnbarcoded = afterBooks.filter(
      (book) => !isBarcodedBook(book) && !book.deleted,
    );

    if (afterUnbarcoded.length > beforeUnbarcoded.length) {
      added += afterUnbarcoded.length - beforeUnbarcoded.length;
    } else if (beforeUnbarcoded.length > afterUnbarcoded.length) {
      deleted += beforeUnbarcoded.length - afterUnbarcoded.length;
    }

    return { added, updated, deleted };
  };

  const getLatestTimestamp = (first?: string, second?: string) => {
    if (!first && !second) return new Date().toISOString();
    if (!first) return second as string;
    if (!second) return first;
    return new Date(first).getTime() >= new Date(second).getTime()
      ? first
      : second;
  };

  // Handler for bulk uploading all crops to database via garden-sync batch endpoint
  const handleBulkUploadAllCrops = async (
    silent = false,
    forceUpload = false,
    trueSilent = false,
  ) => {
    // Load directly from SQLite so we always have fresh data
    let allCrops = await SavedCropsStorage.loadFromStorage(documentId);
    const allCultivations =
      await SavedCropsStorage.loadCultivations(documentId);
    const allTileTemplates =
      await SavedCropsStorage.loadTileTemplates(documentId);

    // FORCE UPLOAD MODE: Mark all crops and books as dirty to bypass delta-sync checks
    if (forceUpload) {
      const now = new Date().toISOString();
      allCrops = allCrops.map((crop) => ({
        ...crop,
        isDirty: true,
        lastEdited: now,
        books: (crop.books || []).map((book) => ({
          ...book,
          isDirty: true,
          isSynced: false,
          lastEdited: now,
        })),
      }));
    }

    return performBulkUpload();

    async function performBulkUpload() {
      if (!trueSilent) {
        setUnifiedSyncModalOpen(true);
        setUnifiedSyncDisplayPhase("progress");
      }
      setSyncPhase("uploading");
      setIsBulkUploading(true);
      setUploadStatusText("Checking for changes...");
      setBulkUploadProgress({ current: 0, total: allCrops?.length || 0 });

      let successfulCrops = 0;
      let skippedCrops = 0;
      let failedCrops = 0;
      let totalBooksInserted = 0;
      let totalBooksUpdated = 0;
      let totalBooksDeleted = 0;
      const cropResults: any[] = [];
      const unchangedCrops: string[] = [];
      const newlyCreatedCrops: string[] = [];
      const deletedCrops: string[] = [];
      const errors: string[] = [];
      let gardensUploaded = 0;
      const gardenConflicts = 0;

      try {
        const gardenId = documentId;
        const localGarden = gardens.find((g) => g.id === gardenId);
        const gardenName =
          collectionDisplayNames[gardenId] || collectionName || gardenId;

        // ── Early exit if no crops ──────────────────────────────────────────
        // Only exit early if the garden is also clean — a dirty garden may have
        // cultivations that need uploading even when the crop list is empty.
        if ((!allCrops || allCrops.length === 0) && !localGarden?.isDirty) {
          if (!silent && !trueSilent) {
            setSyncResultDetails({
              type: "upload",
              success: true,
              successfulCrops: 0,
              skippedCrops: 0,
              failedCrops: 0,
              totalBooksInserted: 0,
              totalBooksUpdated: 0,
              totalBooksDeleted: 0,
              cropResults: [],
              unchangedCrops: [],
              newlyCreatedCrops: [],
              deletedCrops: [],
              errors: [],
              gardensUploaded: 0,
              gardenConflicts: 0,
            });
            setUnifiedSyncDisplayPhase("result");
          }
          return {
            success: true,
            cropsProcessed: 0,
            skippedCrops: 0,
            booksInserted: 0,
            booksUpdated: 0,
            booksDeleted: 0,
            failedCrops: 0,
            cropResults: [],
            unchangedCrops: [],
            errors: [],
            gardensUploaded: 0,
            gardenConflicts: 0,
          };
        }
        // Normalise allCrops to an empty array if null (dirty garden, no crops yet)
        allCrops = allCrops ?? [];

        // ── Identify dirty crops ────────────────────────────────────────────
        const lastGardenSyncAt = await SavedCropsStorage.getMetadata(
          `last_garden_sync_at_${gardenId}`,
        );
        const toTimestamp = (v?: string | null) =>
          v ? new Date(v).getTime() : 0;

        const changedCrops = allCrops.filter((crop) => {
          if (
            crop.isDirty ||
            crop.isLocalOnly ||
            crop.imageNeedsUpload ||
            crop.isDeleted
          ) {
            return true;
          }
          if ((crop.books || []).some((b) => b.isDirty === true)) {
            return true;
          }
          if (!crop.lastSyncedAt) return true; // never synced
          const localEditTs = toTimestamp(crop.lastEdited || crop.dateCreated);
          const lastSyncTs = toTimestamp(crop.lastSyncedAt);
          if (localEditTs > lastSyncTs) return true;
          return false;
        });

        const syncPlanSkippedCrops = allCrops.length - changedCrops.length;
        unchangedCrops.push(
          ...allCrops
            .filter((c) => !changedCrops.some((d) => d.id === c.id))
            .map((c) => c.name),
        );

        // Empty gardens can still need upload so the remote garden row exists.
        const gardenNeedsSync =
          !!localGarden &&
          (localGarden.isDirty === true || localGarden.source === "local");

        // Any cultivation edited/created after the last garden sync needs uploading.
        // Also treat the garden as needing a cultivation upload when isDirty is set —
        // this catches the case where a combined sync runs download (which updates the
        // watermark) immediately before upload, making the watermark-only check blind
        // to cultivations saved earlier in the same session.
        const cultivationsNeedSync =
          (localGarden?.isDirty && allCultivations.length > 0) ||
          allCultivations.some(
            (c) =>
              toTimestamp(c.editedAt ?? c.savedAt) >
              toTimestamp(lastGardenSyncAt),
          );

        const tileTemplatesNeedSync =
          (localGarden?.isDirty && allTileTemplates.length > 0) ||
          allTileTemplates.some(
            (t) =>
              toTimestamp(t.editedAt ?? t.createdAt) >
              toTimestamp(lastGardenSyncAt),
          );

        if (
          changedCrops.length === 0 &&
          !cultivationsNeedSync &&
          !tileTemplatesNeedSync &&
          !gardenNeedsSync
        ) {
          console.log("[GardenScreen] All crops unchanged — skipping upload");

          if (!silent && !trueSilent) {
            setSyncResultDetails({
              type: "upload",
              success: true,
              successfulCrops: 0,
              skippedCrops: syncPlanSkippedCrops,
              failedCrops: 0,
              totalBooksInserted: 0,
              totalBooksUpdated: 0,
              totalBooksDeleted: 0,
              cropResults: [],
              unchangedCrops,
              newlyCreatedCrops: [],
              deletedCrops: [],
              errors: [],
              gardensUploaded,
              gardenConflicts,
            });
            setUnifiedSyncDisplayPhase("result");
          }
          return {
            success: true,
            cropsProcessed: 0,
            skippedCrops: syncPlanSkippedCrops,
            booksInserted: 0,
            booksUpdated: 0,
            booksDeleted: 0,
            failedCrops: 0,
            cropResults: [],
            unchangedCrops,
            errors: [],
            gardensUploaded,
            gardenConflicts,
          };
        }

        setUploadStatusText("Uploading crops...");
        setBulkUploadProgress({ current: 0, total: changedCrops.length });

        // ── Upload images first (populate remoteImageUrl before payload build) ──
        for (const crop of changedCrops) {
          if (crop.imageNeedsUpload && crop.localImageUri) {
            try {
              const uploadResult = await uploadCropImageToCloud(
                documentId,
                crop.id,
                crop.localImageUri,
              );
              if (uploadResult.success && uploadResult.remoteImageUrl) {
                crop.remoteImageUrl = uploadResult.remoteImageUrl;
                crop.imageNeedsUpload = false;
                console.log(
                  `[GardenScreen] Image uploaded for "${crop.name}": ${uploadResult.remoteImageUrl.substring(0, 60)}`,
                );
              }
            } catch (imgErr) {
              console.error(
                `[GardenScreen] Image upload failed for "${crop.name}":`,
                imgErr,
              );
            }
          }
        }

        // ── Build dirty-books map ───────────────────────────────────────────
        // 'full' (forceUpload) → all books; 'delta' → only dirty/unsynced books
        const dirtyBooksByCropId = new Map<string, Book[]>();
        for (const crop of changedCrops) {
          const books = crop.books || [];
          dirtyBooksByCropId.set(
            crop.id,
            forceUpload ? books : books.filter((b) => !b.isSynced),
          );
        }

        // ── Build and send batch payload ────────────────────────────────────
        const gardenPayloadData = localGarden
          ? {
              // First-sync fallback: if local ownership was never stamped,
              // use current signed-in user for newly synced gardens only.
              ...(() => {
                const isNewGardenForEndpoint =
                  localGarden.source === "local" ||
                  !localGarden.lastSyncedToDatabase;
                const creatorIdForSync =
                  localGarden.ownedBy ??
                  localGarden.createdBy ??
                  (isNewGardenForEndpoint ? user?.userId : undefined);
                return {
                  ownedBy: creatorIdForSync,
                  createdBy: creatorIdForSync,
                };
              })(),
              name: gardenName,
              createdDate: localGarden.createdDate,
              lastEditedDate: localGarden.lastEditedDate,
              lastModified: localGarden.lastModified,
              visibility: localGarden.visibility,
            }
          : undefined;

        const payload = buildGardenSyncUploadPayload(
          gardenId,
          gardenPayloadData,
          changedCrops,
          dirtyBooksByCropId,
          forceUpload ? "full" : "delta",
          allCultivations,
          allTileTemplates,
          user?.userId,
          user?.displayName,
        );

        console.log(
          `[GardenScreen] pushGardenSync: ${changedCrops.length} crops, mode=${payload.sync_mode}`,
        );

        const syncResponse = await pushGardenSync(
          serverlessUrl,
          gardenId,
          payload,
        );

        // ── Process response ────────────────────────────────────────────────
        const cropResultMap = new Map(
          syncResponse.crops.map((r) => [r.crop_id, r]),
        );

        if (syncResponse.garden) {
          gardensUploaded++;
          markGardenSynced(gardenId);
        }

        totalBooksInserted += syncResponse.books.inserted;
        totalBooksUpdated += syncResponse.books.updated;
        totalBooksDeleted += syncResponse.books.deleted;

        const syncNow = new Date().toISOString();

        for (const crop of changedCrops) {
          const serverResult = cropResultMap.get(crop.id);
          const dirtyBooks = dirtyBooksByCropId.get(crop.id) ?? [];
          const deletedBooksCount = dirtyBooks.filter(
            (b) => b.deleted === true,
          ).length;

          try {
            if (crop.isDeleted) {
              // Remove from in-memory index.  The soft-deleted row is intentionally
              // kept in SQLite — hard-deleting by crop_id (without a garden_id filter)
              // would nuke the destination row created by moveCrop(), causing data loss.
              removeCropEntry(crop.id);
              deletedCrops.push(crop.name);
            } else {
              // Clear dirty flags after successful sync
              const cleanedBooks = (crop.books || []).map((book) => ({
                ...book,
                isDirty: false,
                isSynced: true,
              }));
              const mergedCrop: Crop = {
                ...crop,
                books: cleanedBooks,
                imageNeedsUpload: false,
                lastSyncedAt: syncNow,
                isLocalOnly: false,
                isDirty: false,
              };
              await SavedCropsStorage.saveCrop(mergedCrop, documentId);
              upsertCropEntry(cropToIndexEntry(mergedCrop));

              // If this crop is currently loaded in CropContext (e.g. HarvestScreen
              // is mounted), clear in-memory dirty flags so autosave doesn't
              // re-dirty the books we just synced.
              if (loadedCrop?.id === crop.id) {
                await markCropSynced(
                  {
                    isDirty: false,
                    isLocalOnly: false,
                    lastSyncedAt: syncNow,
                    imageNeedsUpload: false,
                  },
                  cleanedBooks,
                );
                // Force-reload so HarvestScreen re-derives its state from
                // the freshly cleaned storage rather than stale in-memory data.
                await loadCrop(crop.id, documentId, true);
              }
            }

            successfulCrops++;

            if (serverResult?.operation === "insert") {
              newlyCreatedCrops.push(crop.name);
            }

            const nonDeletedDirtyBooks = dirtyBooks.filter((b) => !b.deleted);
            const isNewOnServer = serverResult?.operation === "insert";
            const dbAdded =
              !crop.isDeleted && isNewOnServer
                ? nonDeletedDirtyBooks.length
                : 0;
            const dbUpdated =
              !crop.isDeleted && !isNewOnServer
                ? nonDeletedDirtyBooks.length
                : 0;
            const opLabel = crop.isDeleted
              ? "Removed from server"
              : isNewOnServer
                ? "New crop created on server"
                : "Updated on server";
            cropResults.push({
              name: crop.name,
              operation: opLabel,
              isDeleted: crop.isDeleted ?? false,
              localBookChanges: { added: 0, updated: 0, deleted: 0 },
              databaseBookChanges: {
                added: dbAdded,
                updated: dbUpdated,
                deleted: deletedBooksCount,
              },
              inserted: dbAdded,
              updated: dbUpdated,
              deleted: deletedBooksCount,
            });
          } catch (saveErr: any) {
            failedCrops++;
            errors.push(`Save failed for "${crop.name}": ${saveErr.message}`);
            console.error(
              "[GardenScreen] Failed to save crop after sync:",
              saveErr,
            );
          }

          setBulkUploadProgress({
            current: successfulCrops + skippedCrops + failedCrops,
            total: changedCrops.length,
          });
        }

        // ── Result modal ────────────────────────────────────────────────────
        const totalSkippedCrops = skippedCrops + syncPlanSkippedCrops;
        if (!silent && !trueSilent) {
          setSyncResultDetails({
            type: "upload",
            success: failedCrops === 0,
            successfulCrops,
            skippedCrops: totalSkippedCrops,
            failedCrops,
            totalBooksInserted,
            totalBooksUpdated,
            totalBooksDeleted,
            cropResults,
            unchangedCrops,
            newlyCreatedCrops,
            deletedCrops,
            errors,
            gardensUploaded,
            gardenConflicts,
          });
          setUnifiedSyncDisplayPhase("result");
        }

        // ── Persist watermark ───────────────────────────────────────────────
        await SavedCropsStorage.setMetadata(
          `last_garden_sync_at_${gardenId}`,
          new Date().toISOString(),
        ).catch((e) =>
          console.warn("[GardenScreen] Failed to persist sync timestamp:", e),
        );
        await refreshCropIndex().catch((e) =>
          console.warn(
            "[GardenScreen] refreshCropIndex after upload failed:",
            e,
          ),
        );

        return {
          success: failedCrops === 0,
          cropsProcessed: successfulCrops,
          skippedCrops: totalSkippedCrops,
          booksInserted: totalBooksInserted,
          booksUpdated: totalBooksUpdated,
          booksDeleted: totalBooksDeleted,
          failedCrops,
          cropResults,
          unchangedCrops,
          newlyCreatedCrops,
          deletedCrops,
          errors,
          gardensUploaded,
          gardenConflicts,
        };
      } catch (error) {
        console.error("[GardenScreen] Bulk upload error:", error);
        if (!silent) {
          if (Platform.OS === "web") {
            alert("Error - An unexpected error occurred during bulk upload.");
          } else {
            Alert.alert(
              "Error",
              "An unexpected error occurred during bulk upload.",
            );
          }
        }
        return {
          success: false,
          cropsProcessed: 0,
          skippedCrops: 0,
          booksInserted: 0,
          booksUpdated: 0,
          booksDeleted: 0,
          failedCrops: 0,
          cropResults: [],
          unchangedCrops: [],
          errors: [(error as Error).message],
        };
      } finally {
        setSyncPhase(null);
        setIsBulkUploading(false);
        setBulkUploadProgress({ current: 0, total: 0 });
        setUploadStatusText("");
      }
    }
  };

  // Handler for bulk downloading all crops from database via garden-sync batch endpoint
  const handleBulkDownloadAllCrops = async (
    silent = false,
    trueSilent = false,
  ) => {
    return performBulkDownload();

    async function performBulkDownload() {
      if (!trueSilent) {
        setUnifiedSyncModalOpen(true);
        setUnifiedSyncDisplayPhase("progress");
      }
      setSyncPhase("downloading");
      setIsBulkDownloading(true);
      setBulkDownloadProgress({ current: 0, total: 0 });

      let newCount = 0;
      let updatedCount = 0;
      let existingCount = 0;
      let deletedCount = 0;
      let failCount = 0;
      const errors: string[] = [];
      const addedCropNames: string[] = [];
      const removedCropNames: string[] = [];
      const unchangedCropNames: string[] = [];
      const cropResults: any[] = [];
      let gardensDownloaded = 0;
      let gardensUpdated = 0;
      let gardensDeleted = 0;

      try {
        // ── Read watermark ──────────────────────────────────────────────────
        const since = await SavedCropsStorage.getMetadata(
          `last_garden_sync_at_${documentId}`,
        );

        // ── Single GET to /garden-sync/:gardenId ───────────────────────────
        console.log(
          `[GardenScreen] Download: fetchGardenSync${since ? ` (since ${since})` : " (full)"}`,
        );
        let syncData;
        try {
          syncData = await fetchGardenSync(
            serverlessUrl,
            documentId,
            since ?? undefined,
            true, // includeDeleted
          );
        } catch (downloadError: any) {
          const errorMessage = String(downloadError?.message ?? "");
          if (errorMessage.includes("fetchGardenSync failed (404)")) {
            console.log(
              `[GardenScreen] Download: garden \"${documentId}\" not found on server yet; treating as empty remote state`,
            );
            syncData = {
              success: true,
              garden: null,
              crops: [],
              crops_count: 0,
              cultivations: [],
              cultivations_count: 0,
              tile_templates: [],
              tile_templates_count: 0,
              since: since ?? null,
              server_time: new Date().toISOString(),
            };
          } else {
            throw downloadError;
          }
        }

        // ── Garden metadata ────────────────────────────────────────────────
        const localGarden = gardens.find((g) => g.id === documentId);
        const remoteGarden = syncData.garden;
        if (remoteGarden && localGarden) {
          const remoteCreatorId =
            String(
              remoteGarden.created_by_firebase_id ||
                remoteGarden.created_by ||
                "",
            ).trim() || undefined;
          const remoteCreatorName =
            String(remoteGarden.created_by_display_name || "").trim() ||
            undefined;
          const localTs = new Date(
            localGarden.lastEditedDate ||
              localGarden.lastModified ||
              localGarden.createdDate ||
              0,
          ).getTime();
          const remoteTs = new Date(remoteGarden.edited_date || 0).getTime();
          const shouldHydrateCreator =
            (remoteCreatorId && remoteCreatorId !== localGarden.createdBy) ||
            (remoteCreatorName &&
              remoteCreatorName !== localGarden.createdByName);

          if (remoteTs > localTs || shouldHydrateCreator) {
            const gardenUpdates: Partial<Garden> = {
              ...(remoteTs > localTs
                ? {
                    name: remoteGarden.name,
                    lastEditedDate: remoteGarden.edited_date,
                    lastSyncedToDatabase: new Date().toISOString(),
                    isDirty: false,
                    visibility: remoteGarden.private ? "private" : "shared",
                  }
                : null),
              ...(remoteCreatorId
                ? {
                    createdBy: remoteCreatorId,
                    ownedBy: localGarden.ownedBy ?? remoteCreatorId,
                  }
                : null),
              ...(remoteCreatorName
                ? { createdByName: remoteCreatorName }
                : null),
            };

            updateGarden(documentId, gardenUpdates);

            const persistedGardens = gardens.map((garden) =>
              garden.id === documentId
                ? { ...garden, ...gardenUpdates }
                : garden,
            );
            await SavedCropsStorage.saveGardensToStorage(persistedGardens);
            gardensUpdated++;
          }
          if (remoteGarden.deleted && !localGarden.isDirty) {
            gardensDeleted++;
          }
        } else if (remoteGarden && !localGarden) {
          gardensDownloaded++;
        }

        // ── Load local crops ───────────────────────────────────────────────
        const allLocalCrops =
          await SavedCropsStorage.loadFromStorage(documentId);
        const localCropMap = new Map(allLocalCrops.map((c) => [c.id, c]));

        setBulkDownloadProgress({ current: 0, total: syncData.crops.length });

        // ── Process each crop from the server ──────────────────────────────
        for (let i = 0; i < syncData.crops.length; i++) {
          const serverCrop = syncData.crops[i];
          const localCrop = localCropMap.get(serverCrop.crop_id);

          try {
            // ── Deletion ──────────────────────────────────────────────────
            if (serverCrop.deleted === true) {
              if (localCrop && !localCrop.isDirty) {
                await softDeleteCrop(serverCrop.crop_id);
                removedCropNames.push(localCrop.name);
                deletedCount++;
              } else if (localCrop && localCrop.isDirty) {
                console.warn(
                  `[GardenScreen] Crop "${localCrop.name}" deleted on server but has local changes — keeping local.`,
                );
              }
              setBulkDownloadProgress({
                current: i + 1,
                total: syncData.crops.length,
              });
              continue;
            }

            // ── Build remote Crop from server data ────────────────────────
            const remoteCrop = mapGardenSyncCropToType(
              serverCrop,
              serverCrop.books ?? [],
            );

            if (localCrop) {
              // ── Merge with local ─────────────────────────────────────────
              const originalBooks = localCrop.books || [];
              const mergeResult = mergeBooksByLastEdited(
                originalBooks,
                remoteCrop.books || [],
              );
              const mergedBooks = mergeResult.merged;

              // Resolve metadata: newer edited_date wins
              let resolvedName = localCrop.name;
              let resolvedType = localCrop.type;
              let resolvedNotes = localCrop.notes;
              let resolvedNotifiedTarget = localCrop.notifiedTarget;
              let resolvedTileTemplate = localCrop.tileTemplate;
              // Criteria are never cleared by sync: an older backend that omits the
              // field must not wipe them, so fall back to whichever side has them.
              let resolvedCultivation =
                localCrop.cultivation ?? remoteCrop.cultivation;
              const remoteCreatedBy =
                String(
                  remoteCrop.createdBy || serverCrop.created_by || "",
                ).trim() || undefined;
              const remoteCreatedByName =
                String(
                  remoteCrop.createdByName ||
                    serverCrop.created_by_display_name ||
                    "",
                ).trim() || undefined;
              const resolvedCreatedBy =
                remoteCreatedBy ||
                String(localCrop.createdBy || "").trim() ||
                undefined;
              const resolvedCreatedByName =
                remoteCreatedByName ||
                String(localCrop.createdByName || "").trim() ||
                undefined;
              let resolvedRemoteImageUrl =
                localCrop.remoteImageUrl || undefined;
              let localImageUriForPersist: string | undefined =
                localCrop.localImageUri;

              const metadataComparison = compareCropDates(
                localCrop,
                serverCrop,
              );
              if (metadataComparison === "remote-newer") {
                resolvedName = serverCrop.name || localCrop.name;
                resolvedType = serverCrop.type || localCrop.type;
                resolvedNotes = serverCrop.notes ?? localCrop.notes;
                resolvedNotifiedTarget =
                  serverCrop.notifytarget ?? localCrop.notifiedTarget;
                resolvedTileTemplate = remoteCrop.tileTemplate;
                resolvedCultivation =
                  remoteCrop.cultivation ?? localCrop.cultivation;
                resolvedRemoteImageUrl =
                  serverCrop.image_url || localCrop.remoteImageUrl || undefined;
                localImageUriForPersist = undefined;
              }
              if (localCrop.imageNeedsUpload && localCrop.localImageUri) {
                localImageUriForPersist = localCrop.localImageUri;
              }

              const mergedCrop: Crop = {
                ...localCrop,
                name: resolvedName,
                type: resolvedType,
                notes: resolvedNotes,
                notifiedTarget: resolvedNotifiedTarget,
                tileTemplate: resolvedTileTemplate,
                cultivation: resolvedCultivation,
                books: mergedBooks,
                remoteImageUrl: resolvedRemoteImageUrl,
                localImageUri: localImageUriForPersist,
                imageNeedsUpload: localCrop.imageNeedsUpload,
                dateCreated:
                  localCrop.dateCreated ||
                  serverCrop.created_date ||
                  new Date().toISOString(),
                lastEdited: getLatestTimestamp(
                  localCrop.lastEdited || localCrop.dateCreated,
                  serverCrop.edited_date ||
                    serverCrop.created_date ||
                    undefined,
                ),
                lastSyncedAt: new Date().toISOString(),
                isLocalOnly: false,
                isDirty: false,
                isDeleted: serverCrop.deleted || false,
                createdBy: resolvedCreatedBy,
                createdByName: resolvedCreatedByName,
              };

              const localCounts = getLocalSyncCounts(
                originalBooks,
                mergedBooks,
              );
              const metadataChanged =
                resolvedName !== localCrop.name ||
                resolvedType !== localCrop.type ||
                (resolvedNotifiedTarget || "") !==
                  (localCrop.notifiedTarget || "") ||
                JSON.stringify(resolvedTileTemplate || null) !==
                  JSON.stringify(localCrop.tileTemplate || null) ||
                JSON.stringify(resolvedCultivation || null) !==
                  JSON.stringify(localCrop.cultivation || null) ||
                (resolvedCreatedBy || "") !== (localCrop.createdBy || "") ||
                (resolvedCreatedByName || "") !==
                  (localCrop.createdByName || "") ||
                (resolvedRemoteImageUrl || "") !==
                  (localCrop.remoteImageUrl || "");

              if (
                localCounts.added + localCounts.updated + localCounts.deleted >
                  0 ||
                metadataChanged
              ) {
                await SavedCropsStorage.saveCrop(mergedCrop, documentId);
                upsertCropEntry(cropToIndexEntry(mergedCrop));

                // If this crop is loaded in CropContext, reload so in-memory
                // state reflects the merged data from the server.
                if (loadedCrop?.id === serverCrop.crop_id) {
                  await loadCrop(serverCrop.crop_id, documentId, true);
                }

                updatedCount++;

                // Build details for result modal
                const metadataChanges: any = {};
                if (resolvedName !== localCrop.name) {
                  metadataChanges.name = {
                    from: localCrop.name,
                    to: resolvedName,
                  };
                }
                if (resolvedType !== localCrop.type) {
                  metadataChanges.type = {
                    from: localCrop.type,
                    to: resolvedType,
                  };
                }
                if (
                  (resolvedNotifiedTarget || "") !==
                  (localCrop.notifiedTarget || "")
                ) {
                  metadataChanges.notifyTarget = {
                    from: localCrop.notifiedTarget,
                    to: resolvedNotifiedTarget,
                  };
                }
                if (
                  (resolvedRemoteImageUrl || "") !==
                  (localCrop.remoteImageUrl || "")
                ) {
                  metadataChanges.image = {
                    from: localCrop.remoteImageUrl,
                    to: resolvedRemoteImageUrl,
                  };
                }
                if (
                  JSON.stringify(resolvedTileTemplate || null) !==
                  JSON.stringify(localCrop.tileTemplate || null)
                ) {
                  metadataChanges.tileTemplate = {
                    from: localCrop.tileTemplate,
                    to: resolvedTileTemplate,
                  };
                }

                const localBooksMap = new Map(
                  originalBooks.map((b) => [
                    b.humeLibraryData?.item_barcode ?? "",
                    b,
                  ]),
                );
                const booksAddedDetails = mergedBooks
                  .filter(
                    (b) =>
                      !b.deleted &&
                      !localBooksMap.has(b.humeLibraryData?.item_barcode ?? ""),
                  )
                  .slice(0, 10)
                  .map((b) => ({
                    title:
                      b.Title || b.humeLibraryData?.catalog_title || "Unknown",
                    barcode: b.humeLibraryData?.item_barcode,
                  }));
                const booksUpdatedDetails = mergedBooks
                  .filter((b) => {
                    if (b.deleted) return false;
                    const local = localBooksMap.get(
                      b.humeLibraryData?.item_barcode ?? "",
                    );
                    return (
                      local && (b.lastEdited || "") !== (local.lastEdited || "")
                    );
                  })
                  .slice(0, 10)
                  .map((b) => ({
                    title:
                      b.Title || b.humeLibraryData?.catalog_title || "Unknown",
                    barcode: b.humeLibraryData?.item_barcode,
                  }));
                const booksDeletedDetails = mergedBooks
                  .filter((b) => {
                    const local = localBooksMap.get(
                      b.humeLibraryData?.item_barcode ?? "",
                    );
                    return b.deleted === true && local?.deleted !== true;
                  })
                  .slice(0, 10)
                  .map((b) => ({
                    title:
                      b.Title || b.humeLibraryData?.catalog_title || "Unknown",
                    barcode: b.humeLibraryData?.item_barcode,
                  }));

                cropResults.push({
                  name: mergedCrop.name,
                  operation: "Downloaded and merged with local changes",
                  isDeleted: false,
                  metadataChanges:
                    Object.keys(metadataChanges).length > 0
                      ? metadataChanges
                      : undefined,
                  booksAdded:
                    booksAddedDetails.length > 0
                      ? booksAddedDetails
                      : undefined,
                  booksUpdated:
                    booksUpdatedDetails.length > 0
                      ? booksUpdatedDetails
                      : undefined,
                  booksDeleted:
                    booksDeletedDetails.length > 0
                      ? booksDeletedDetails
                      : undefined,
                  localBookChanges: localCounts,
                  databaseBookChanges: { added: 0, updated: 0, deleted: 0 },
                  inserted: localCounts.added,
                  updated: localCounts.updated,
                  deleted: localCounts.deleted,
                });
              } else {
                existingCount++;
                unchangedCropNames.push(mergedCrop.name);
              }
            } else {
              // ── New crop from server ─────────────────────────────────────
              const newCrop: Crop = {
                ...remoteCrop,
                lastSyncedAt: new Date().toISOString(),
              };
              await SavedCropsStorage.saveCrop(newCrop, documentId);
              upsertCropEntry(cropToIndexEntry(newCrop));
              addedCropNames.push(remoteCrop.name);
              newCount++;

              const booksAddedDetails = (remoteCrop.books || [])
                .filter((b) => !b.deleted)
                .slice(0, 10)
                .map((b) => ({
                  title:
                    b.Title || b.humeLibraryData?.catalog_title || "Unknown",
                  barcode: b.humeLibraryData?.item_barcode,
                }));

              cropResults.push({
                name: remoteCrop.name,
                operation: "Downloaded from database",
                isDeleted: false,
                booksAdded:
                  booksAddedDetails.length > 0 ? booksAddedDetails : undefined,
                localBookChanges: {
                  added:
                    remoteCrop.books?.filter((b) => !b.deleted).length ?? 0,
                  updated: 0,
                  deleted: 0,
                },
                databaseBookChanges: { added: 0, updated: 0, deleted: 0 },
                inserted:
                  remoteCrop.books?.filter((b) => !b.deleted).length ?? 0,
                updated: 0,
                deleted: 0,
              });
            }
          } catch (cropError: any) {
            failCount++;
            errors.push(
              `Crop "${serverCrop.name ?? serverCrop.crop_id}": ${cropError.message}`,
            );
            console.error(
              "[GardenScreen] Error processing downloaded crop:",
              cropError,
            );
          }

          setBulkDownloadProgress({
            current: i + 1,
            total: syncData.crops.length,
          });
        }

        // ── Merge cultivations from server response (non-fatal) ────────────
        try {
          const downloadedCultivations = (syncData.cultivations ?? []).map(
            (c) => mapDatabaseCultivationToSavedCultivation(c as any),
          );
          if (downloadedCultivations.length > 0) {
            await mergeCultivations(downloadedCultivations);
          }
          console.log(
            `[GardenScreen] Cultivation download: ${downloadedCultivations.length} cultivations merged`,
          );
        } catch (cultivationError) {
          console.warn(
            "[GardenScreen] Cultivation merge failed (non-fatal):",
            cultivationError,
          );
        }

        // ── Merge tile templates from server response (non-fatal) ──────────
        try {
          const downloadedTemplates = (syncData.tile_templates ?? []).map((t) =>
            mapRecordToSocialTileTemplate(t as any),
          );
          if (downloadedTemplates.length > 0) {
            await mergeTileTemplates(downloadedTemplates);
          }
          console.log(
            `[GardenScreen] Tile template download: ${downloadedTemplates.length} templates merged`,
          );
        } catch (templateError) {
          console.warn(
            "[GardenScreen] Tile template merge failed (non-fatal):",
            templateError,
          );
        }

        // ── Result modal ───────────────────────────────────────────────────
        const successCount = newCount + updatedCount + deletedCount;
        const totalBooksAdded = cropResults.reduce(
          (s, r) => s + (r.localBookChanges?.added ?? 0),
          0,
        );
        const totalBooksUpdated = cropResults.reduce(
          (s, r) => s + (r.localBookChanges?.updated ?? 0),
          0,
        );
        const totalBooksDeleted = cropResults.reduce(
          (s, r) => s + (r.localBookChanges?.deleted ?? 0),
          0,
        );
        if (!silent && !trueSilent) {
          setSyncResultDetails({
            type: "download",
            success: failCount === 0,
            successfulCrops: successCount,
            skippedCrops: existingCount,
            failedCrops: failCount,
            totalBooksInserted: totalBooksAdded,
            totalBooksUpdated: totalBooksUpdated,
            totalBooksDeleted: totalBooksDeleted,
            cropResults,
            unchangedCrops: unchangedCropNames,
            newlyCreatedCrops: addedCropNames,
            deletedCrops: removedCropNames,
            errors,
            newCount,
            updatedCount,
            existingCount,
            deletedCount,
            gardensDownloaded,
            gardensUpdated,
            gardensDeleted,
          });
          setUnifiedSyncDisplayPhase("result");
        }

        // ── Persist watermark ──────────────────────────────────────────────
        await SavedCropsStorage.setMetadata(
          `last_garden_sync_at_${documentId}`,
          new Date().toISOString(),
        ).catch((e) =>
          console.warn("[GardenScreen] Failed to persist sync timestamp:", e),
        );

        return {
          success: failCount === 0,
          newCount,
          updatedCount,
          existingCount,
          deletedCount,
          totalProcessed: successCount,
          failCount,
          errors,
          totalBooksAdded,
          totalBooksUpdated,
          totalBooksDeleted,
          gardensDownloaded,
          gardensUpdated,
          gardensDeleted,
          newlyCreatedCrops: addedCropNames,
          deletedCrops: removedCropNames,
          unchangedCrops: unchangedCropNames,
          cropResults,
        };
      } catch (error) {
        console.error("[GardenScreen] Bulk download error:", error);
        if (!silent) {
          if (Platform.OS === "web") {
            alert("Error - An unexpected error occurred during bulk download.");
          } else {
            Alert.alert(
              "Error",
              "An unexpected error occurred during bulk download.",
            );
          }
        }
        return {
          success: false,
          newCount: 0,
          updatedCount: 0,
          existingCount: 0,
          deletedCount: 0,
          totalProcessed: 0,
          failCount: 1,
          errors: [(error as Error).message],
        };
      } finally {
        setSyncPhase(null);
        setIsBulkDownloading(false);
        setBulkDownloadProgress({ current: 0, total: 0 });
        // Refresh the crop index regardless of success/failure — partial downloads
        // may have written crops to local storage that the stale index doesn't reflect.
        await refreshCropIndex().catch((e) =>
          console.warn(
            "[GardenScreen] refreshCropIndex after download failed:",
            e,
          ),
        );
      }
    }
  };

  const handleSilentSync = async () => {
    await handleBulkDownloadAllCrops(true, true);
    await handleBulkUploadAllCrops(true, false, true);
  };

  // Handle selection changes from CropList
  const handleSelectionChange = (
    selectedIds: Set<string>,
    selectionMode: boolean,
  ) => {
    setSelectedCropIds(selectedIds);
    setIsSelectionMode(selectionMode);
  };

  // Clear all selections and exit selection mode
  const clearSelections = () => {
    setSelectedCropIds(new Set());
    setIsSelectionMode(false);
  };

  // Handle batch deletion of selected crops
  const handleDeleteSelected = () => {
    if (selectedCropIds.size === 0) return;

    const crops = activeCropIndex;
    const selectedCrops = crops.filter((crop) => selectedCropIds.has(crop.id));
    const cropNames = selectedCrops.map((crop) => crop.name);

    const confirmationMessage =
      selectedCropIds.size === 1
        ? `Are you sure you want to delete "${cropNames[0]}"?`
        : `Are you sure you want to delete ${
            selectedCropIds.size
          } crops?\n\n${cropNames.join(", ")}`;

    if (Platform.OS === "web") {
      if (window.confirm(confirmationMessage)) {
        performBatchDeletion();
      }
    } else {
      Alert.alert("⚠️ Delete Crops", confirmationMessage, [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: performBatchDeletion,
        },
      ]);
    }
  };

  // Perform the actual batch deletion
  const performBatchDeletion = async () => {
    try {
      const cropIdsArray = Array.from(selectedCropIds);

      // Use batch deletion for multiple crops
      if (cropIdsArray.length > 1) {
        await Promise.all(cropIdsArray.map((id) => softDeleteCrop(id)));
      } else if (cropIdsArray.length === 1) {
        await softDeleteCrop(cropIdsArray[0]);
      }

      // Clear selections after successful deletion
      clearSelections();

      // Show success message
      const message =
        selectedCropIds.size === 1
          ? "Crop deleted successfully"
          : `${selectedCropIds.size} crops deleted successfully`;

      if (Platform.OS === "web") {
        alert(message);
      } else {
        Alert.alert("Success", message);
      }
    } catch (error) {
      console.error("Error deleting crops:", error);

      if (Platform.OS === "web") {
        alert("Failed to delete crops. Please try again.");
      } else {
        Alert.alert("Error", "Failed to delete crops. Please try again.");
      }
    }
  };

  // Handle batch merging of selected crops
  const handleMergeSelected = () => {
    if (selectedCropIds.size < 2) {
      const message =
        selectedCropIds.size === 0
          ? "Please select at least 2 crops to merge."
          : "Please select at least one more crop to merge.";

      if (Platform.OS === "web") {
        alert(message);
      } else {
        Alert.alert("Selection Required", message);
      }
      return;
    }

    setIsMergeModalVisible(true);
  };

  // Handle the actual merge operation
  const handlePerformMerge = async (
    newCropName: string,
    preserveOriginals: boolean,
  ) => {
    try {
      // Load full crops for the selected IDs
      const selectedCrops = (
        await Promise.all(
          Array.from(selectedCropIds).map((id) =>
            SavedCropsStorage.loadCropById(id, activeGardenId ?? undefined),
          ),
        )
      ).filter((c): c is NonNullable<typeof c> => c !== null && !c.isDeleted);

      if (selectedCrops.length < 2) {
        console.error("Insufficient crops for merge");
        return;
      }

      // Combine all books with barcode-level deduplication.
      // Real barcodes (not UUID-prefixed) are deduplicated; UUID-keyed books
      // (un-barcoded items) are always kept as-is.
      const seenBarcodes = new Set<string>();
      const allBooks = selectedCrops
        .flatMap((crop) => crop.books)
        .filter((book) => {
          const barcode = book.humeLibraryData?.item_barcode ?? "";
          if (!barcode || barcode.startsWith("UUID-")) {
            // Un-barcoded book — always keep
            return true;
          }
          if (seenBarcodes.has(barcode)) return false;
          seenBarcodes.add(barcode);
          return true;
        });

      const dedupedCount =
        selectedCrops.flatMap((c) => c.books).length - allBooks.length;

      // Merged crops intentionally carry no cultivation criteria, so they can't be refreshed.
      const newCrop = await createAndLoadCrop(
        documentId || "Demo",
        newCropName,
        undefined,
        "To Action",
        allBooks,
      );

      // Immediately unload — the merged crop is already in the garden index;
      // leaving it "loaded" in CropContext would confuse the active harvest view.
      await unloadCrop();

      // Remove original crops if not preserving
      if (!preserveOriginals) {
        await Promise.all(
          Array.from(selectedCropIds).map((cropId) => softDeleteCrop(cropId)),
        );
      }

      clearSelections();

      const dedupNote =
        dedupedCount > 0
          ? ` (${dedupedCount} duplicate barcode${dedupedCount === 1 ? "" : "s"} removed)`
          : "";
      const preservationStatus = preserveOriginals
        ? " Original crops preserved."
        : " Original crops removed.";
      const message = `Created "${newCropName}" with ${allBooks.length} books from ${selectedCrops.length} crops${dedupNote}.${preservationStatus}`;

      if (Platform.OS === "web") {
        alert(message);
      } else {
        Alert.alert("Merge Complete", message);
      }
    } catch (error) {
      console.error("Error merging crops:", error);

      if (Platform.OS === "web") {
        alert("Failed to merge crops. Please try again.");
      } else {
        Alert.alert("Error", "Failed to merge crops. Please try again.");
      }
    }
  };

  // Handle batch moving of selected crops
  const handleMoveSelected = async () => {
    if (selectedCropIds.size === 0) {
      const message = "Please select at least 1 crop to move.";

      if (Platform.OS === "web") {
        alert(message);
      } else {
        Alert.alert("Selection Required", message);
      }
      return;
    }

    setIsMoveModalVisible(true);

    // Fetch and combine local + remote gardens
    setIsLoadingGardens(true);
    try {
      const remoteGardens = await fetchGardensFromDatabase(
        serverlessUrl,
        false,
        user?.userId,
      );
      setCombinedGardens(combineGardens(gardens, remoteGardens));
    } catch (error) {
      console.error("[GardenScreen] Error fetching remote gardens:", error);
      // Fall back to local-only gardens
      setCombinedGardens(
        gardens.map((g) => ({
          id: g.id,
          name: g.name,
          source: "local" as const,
        })),
      );
    } finally {
      setIsLoadingGardens(false);
    }
  };

  // Handle the actual move operation
  const handlePerformMove = async () => {
    if (!selectedTargetGarden) {
      Alert.alert("Selection Required", "Please select a target garden.");
      return;
    }

    try {
      const cropIdsArray = Array.from(selectedCropIds);
      const targetGarden = combinedGardens.find(
        (g) => g.id === selectedTargetGarden,
      );
      const targetGardenName = targetGarden?.name || selectedTargetGarden;

      // Always use the local moveCrop/copyCrop path for all garden types.
      //
      // Rationale:
      //  • moveCrop now assigns a NEW crop ID so the destination row is
      //    completely independent of the source tombstone.  Calling
      //    transferCropsRemote (which moves with the SAME ID) on top of this
      //    would produce two server entries with different IDs — a duplicate.
      //  • The source soft-deletion and the destination creation are both
      //    persisted locally (isDirty=true) and propagated to the server by
      //    auto-sync.  The source garden's next sync pushes the deletion;
      //    the target garden's next sync pushes the new crop as an insert.
      //  • Private and local-only gardens no longer need special-casing:
      //    all gardens are written to SQLite, and sync handles propagation.
      if (shareMode === "copy") {
        await Promise.all(
          cropIdsArray.map((id) => copyCrop(id, selectedTargetGarden)),
        );
      } else {
        await Promise.all(
          cropIdsArray.map((id) => moveCrop(id, selectedTargetGarden)),
        );
      }

      clearSelections();

      const action = shareMode === "copy" ? "copied" : "moved";
      const message = `Successfully ${action} ${cropIdsArray.length} crop${
        cropIdsArray.length === 1 ? "" : "s"
      } to "${targetGardenName}".`;

      if (Platform.OS === "web") {
        alert(message);
      } else {
        Alert.alert("Operation Complete", message);
      }

      setIsMoveModalVisible(false);
      setSelectedTargetGarden("");
    } catch (error) {
      console.error("Error moving/copying crops:", error);

      if (Platform.OS === "web") {
        alert("Failed to move/copy crops. Please try again.");
      } else {
        Alert.alert("Error", "Failed to move/copy crops. Please try again.");
      }
    }
  };

  // Handle opening the garden edit modal
  const handleOpenEditModal = () => {
    setEditModalVisible(true);
  };

  // Handle garden rename from edit modal
  const handleGardenRename = async (newName: string): Promise<void> => {
    if (!documentId) {
      throw new Error("No garden selected");
    }

    const success = await renameGarden(documentId, newName);
    if (!success) {
      throw new Error("Failed to rename garden");
    }
  };

  // Handle garden delete from edit modal
  const handleGardenDelete = async (): Promise<boolean> => {
    if (!documentId) {
      Alert.alert("Error", "No garden selected");
      return false;
    }

    const success = await deleteGarden(documentId);
    return success;
  };

  // Handle password verification for protected gardens
  const handleVerifyPassword = async (password: string): Promise<boolean> => {
    if (!documentId) {
      return false;
    }

    return await verifyGardenPassword(documentId, password);
  };

  // Handle combined sync completion (download + upload)
  const handleSyncComplete = (downloadResult: any, uploadResult: any) => {
    console.log("[GardenScreen] Sync completed, handling results...");

    // Explicitly ensure all loading states are cleared
    setIsBulkDownloading(false);
    setIsBulkUploading(false);
    setBulkDownloadProgress({ current: 0, total: 0 });
    setBulkUploadProgress({ current: 0, total: 0 });

    const totalFailed =
      (downloadResult?.failCount || 0) + (uploadResult?.failedCrops || 0);

    // Aggregate garden stats from both download and upload
    const gardensDownloaded = downloadResult?.gardensDownloaded || 0;
    const gardensUpdated = downloadResult?.gardensUpdated || 0;
    const gardensDeleted = downloadResult?.gardensDeleted || 0;
    const gardensUploaded = uploadResult?.gardensUploaded || 0;
    const gardenConflicts = uploadResult?.gardenConflicts || 0;

    setSyncResultDetails({
      type: "sync",
      success: totalFailed === 0,
      successfulCrops: uploadResult?.cropsProcessed || 0,
      skippedCrops: uploadResult?.skippedCrops || 0,
      failedCrops: totalFailed,
      totalBooksInserted: uploadResult?.booksInserted || 0,
      totalBooksUpdated: uploadResult?.booksUpdated || 0,
      totalBooksDeleted: uploadResult?.booksDeleted || 0,
      cropResults: uploadResult?.cropResults || [],
      unchangedCrops: uploadResult?.unchangedCrops || [],
      newlyCreatedCrops: uploadResult?.newlyCreatedCrops || [],
      deletedCrops: uploadResult?.deletedCrops || [],
      errors: [
        ...(downloadResult?.errors || []),
        ...(uploadResult?.errors || []),
      ],
      downloadResult,
      uploadResult,
      gardensDownloaded,
      gardensUpdated,
      gardensDeleted,
      gardensUploaded,
      gardenConflicts,
      downloadCropResults: downloadResult?.cropResults || [],
      uploadCropResults: uploadResult?.cropResults || [],
      downloadPhase: {
        newCrops: downloadResult?.newCount || 0,
        updatedCrops: downloadResult?.updatedCount || 0,
        deletedCrops: downloadResult?.deletedCount || 0,
        booksAdded: downloadResult?.totalBooksAdded || 0,
        booksUpdated: downloadResult?.totalBooksUpdated || 0,
        booksDeleted: downloadResult?.totalBooksDeleted || 0,
      },
      uploadPhase: {
        newCrops: (uploadResult?.newlyCreatedCrops || []).length,
        updatedCrops: Math.max(
          0,
          (uploadResult?.cropsProcessed || 0) -
            (uploadResult?.newlyCreatedCrops || []).length -
            (uploadResult?.deletedCrops || []).length,
        ),
        deletedCrops: (uploadResult?.deletedCrops || []).length,
        booksInserted: uploadResult?.booksInserted || 0,
        booksUpdated: uploadResult?.booksUpdated || 0,
        booksDeleted: uploadResult?.booksDeleted || 0,
      },
    });

    console.log("[GardenScreen] Showing sync result modal");
    setUnifiedSyncModalOpen(true);
    setUnifiedSyncDisplayPhase("result");
  };

  const handleUnifiedSyncModalClose = () => {
    setUnifiedSyncModalOpen(false);
    setSyncResultDetails(null);
    setUnifiedSyncDisplayPhase("progress");
  };

  /**
   * Auth-gated upload wrapper.
   * If no user is logged in, prompt them to create an account or sign in.
   * If logged in (or after they choose to proceed anyway), run the real upload.
   */
  const handleUploadGuarded = async (silent = false): Promise<any> => {
    // TEMP (anonymous release): allow unsigned users to run upload path.
    // Restore this guard when login-gated sync is re-enabled.
    // if (!user) {
    //   return new Promise((resolve) => {
    //     Alert.alert(
    //       "Account Required",
    //       "You need to sign in to sync crops online. Continue without an account uses local storage only.",
    //       [
    //         {
    //           text: "Sign In / Register",
    //           onPress: () => {
    //             // Navigate to Login screen (Login is in the root stack)
    //             // We resolve undefined so the caller doesn't hang
    //             resolve(undefined);
    //           },
    //         },
    //         {
    //           text: "Cancel",
    //           style: "cancel",
    //           onPress: () => resolve(undefined),
    //         },
    //       ],
    //     );
    //   });
    // }
    return handleBulkUploadAllCrops(silent);
  };

  return (
    <View style={themedStyles.container}>
      <ScrollView style={themedStyles.contentContainer}>
        {/* Auto-sync error banner */}
        {autoSyncError !== null && (
          <View style={themedStyles.autoSyncBanner}>
            <Text style={themedStyles.autoSyncBannerText}>{autoSyncError}</Text>
            <IconButton
              icon="close"
              accessibilityLabel="Dismiss sync error"
              variant="ghost"
              size="sm"
              iconColour={colours.background}
              onPress={() => setAutoSyncError(null)}
            />
          </View>
        )}

        {/* Storage error banner - shown when IDB/SQLite operations fail */}
        {storageError !== null && (
          <View style={themedStyles.autoSyncBanner}>
            <Text style={themedStyles.autoSyncBannerText}>{storageError}</Text>
            <Button
              label="Retry"
              variant="ghost"
              size="sm"
              textStyle={{
                color: colours.background,
                textDecorationLine: "underline",
              }}
              onPress={() => {
                clearStorageError();
                initGardens();
              }}
            />
            <IconButton
              icon="close"
              accessibilityLabel="Dismiss storage error"
              variant="ghost"
              size="sm"
              iconColour={colours.background}
              onPress={clearStorageError}
              style={{ marginLeft: 4 }}
            />
          </View>
        )}

        {/* Database Actions Panel - Primary garden management */}
        <View style={themedStyles.firstSectionSpacer}>
          <DatabaseActionsPanel
            onDownload={handleBulkDownloadAllCrops}
            onUpload={handleUploadGuarded}
            onSilentSync={handleSilentSync}
            isDownloading={isBulkDownloading}
            isUploading={isBulkUploading}
            isGardenLoading={isGardenContextLoading}
            downloadProgress={bulkDownloadProgress}
            uploadProgress={bulkUploadProgress}
            uploadStatusText={uploadStatusText}
            onOpenGardenSelector={() => setGardenSelectorVisible(true)}
            onRequestAccountAccess={() => setAccountModalVisible(true)}
            onSyncComplete={handleSyncComplete}
            onForceUpload={(silent) => handleUploadGuarded(silent)}
          />
        </View>

        {/* Firebase Operations Panel - Legacy operations, collapsed by default 
        <FirebaseOperationsPanel />*/}

        <View style={themedStyles.sectionSpacer}>
          <CropList
            selectedCropIds={selectedCropIds}
            isSelectionMode={isSelectionMode}
            isSyncing={isBulkDownloading || isBulkUploading}
            onSelectionChange={handleSelectionChange}
          />
        </View>
      </ScrollView>

      {/* Floating Action Buttons - at screen level */}
      {isSelectionMode && selectedCropIds.size > 0 && (
        <View style={themedStyles.floatingButtonContainer}>
          <View style={themedStyles.buttonRow}>
            <Button
              label={`Delete (${selectedCropIds.size})`}
              icon="trash"
              variant="destructive"
              size="sm"
              style={themedStyles.floatingActionButton}
              onPress={handleDeleteSelected}
            />

            <Button
              label={`Move (${selectedCropIds.size})`}
              icon="share-social"
              variant="primary"
              size="sm"
              style={themedStyles.floatingActionButton}
              onPress={handleMoveSelected}
            />

            {selectedCropIds.size >= 2 && (
              <Button
                label={`Merge (${selectedCropIds.size})`}
                icon="git-merge"
                variant="secondary"
                size="sm"
                style={themedStyles.floatingActionButton}
                onPress={handleMergeSelected}
              />
            )}

            <Button
              label="Cancel"
              icon="close"
              variant="neutral"
              size="sm"
              style={themedStyles.floatingActionButton}
              onPress={clearSelections}
            />
          </View>
        </View>
      )}

      {/* Batch Merge Modal */}
      <BatchMergeModal
        visible={isMergeModalVisible}
        selectedCropIds={selectedCropIds}
        availableCrops={activeCropIndex}
        onMerge={handlePerformMerge}
        onClose={() => setIsMergeModalVisible(false)}
      />

      {/* Batch Move Modal */}
      <ShareCropModal
        visible={isMoveModalVisible}
        selectedList={null} // Not used for batch mode
        shareMode={shareMode}
        setShareMode={setShareMode}
        selectedTargetGarden={selectedTargetGarden}
        setSelectedTargetGarden={setSelectedTargetGarden}
        gardens={combinedGardens}
        isLoadingGardens={isLoadingGardens}
        currentGardenId={documentId}
        onShareList={handlePerformMove}
        onClose={() => {
          setIsMoveModalVisible(false);
          setSelectedTargetGarden("");
        }}
      />

      {/* Garden Selector Modal */}
      <GardenSelectorModal
        visible={gardenSelectorVisible}
        onClose={() => setGardenSelectorVisible(false)}
      />

      {/* Garden Edit Modal */}
      <GardenEditModal
        visible={editModalVisible}
        gardenId={documentId || ""}
        gardenName={collectionName || ""}
        isProtected={
          gardens.find((g) => g.id === documentId)?.isProtected || false
        }
        visibility={gardens.find((g) => g.id === documentId)?.visibility}
        onRename={handleGardenRename}
        onDelete={handleGardenDelete}
        onVerifyPassword={handleVerifyPassword}
        onVisibilityChange={(isPrivate) =>
          setGardenVisibility(documentId, isPrivate)
        }
        onClose={() => setEditModalVisible(false)}
      />

      {/* Unified Sync Modal — progress and result in one persistent modal */}
      <UnifiedSyncModal
        visible={unifiedSyncModalOpen}
        displayPhase={unifiedSyncDisplayPhase}
        syncPhase={syncPhase ?? "downloading"}
        downloadProgress={bulkDownloadProgress}
        uploadProgress={bulkUploadProgress}
        gardenName={collectionName || documentId}
        syncResultDetails={syncResultDetails}
        onClose={handleUnifiedSyncModalClose}
      />
      <UserAccountModal
        visible={accountModalVisible}
        onClose={() => setAccountModalVisible(false)}
      />
      <OnboardingTooltip
        visible={showGardenTooltip}
        title="Your Garden"
        message="Organise crops into gardens and manage your collections. Create an account to sync and share crops with other users in your tenancy."
        iconName="leaf-outline"
        onDismiss={markGardenSeen}
      />
    </View>
  );
};

const isWeb = Platform.OS === "web";
const webTextSize = (baseSize: number) => {
  if (!isWeb) return baseSize;
  if (baseSize >= 16) return baseSize + 3;
  if (baseSize >= 13) return baseSize + 2;
  return baseSize + 1.5;
};
const webLineHeight = (baseLineHeight: number) =>
  isWeb ? baseLineHeight + 4 : baseLineHeight;

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colours.background,
    },
    contentContainer: {
      flex: 1,
      paddingHorizontal: isWeb ? 12 : 8, // Match AnalyzeScreen on native
      paddingTop: 2,
      paddingBottom: 2,
    },
    sectionContainer: {
      backgroundColor: colours.panelBackground,
      padding: isWeb ? 20 : 16,
      marginVertical: 6,
      borderRadius: 10,
      ...(Platform.OS !== "web"
        ? {
            shadowOffset: { width: 0, height: 1 },
            shadowOpacity: 0.2,
            shadowRadius: 2,
            elevation: 2,
          }
        : null),
    },
    firstSectionSpacer: {
      marginTop: 10,
    },
    sectionSpacer: {
      marginTop: 12,
    },
    sectionTitle: {
      fontSize: webTextSize(18),
      fontWeight: "bold",
      color: colours.text,
      marginBottom: 12,
    },
    syncInfoContainer: {
      marginBottom: 12,
    },
    syncDescription: {
      fontSize: webTextSize(14),
      color: colours.text,
      marginBottom: 8,
      lineHeight: webLineHeight(20),
    },
    lastSyncedText: {
      fontSize: webTextSize(12),
      color: colours.text,
      marginBottom: 4,
    },
    errorText: {
      fontSize: webTextSize(14),
      color: colours.warning,
      marginTop: 4,
    },
    syncButton: {
      backgroundColor: colours.primary,
      padding: 14,
      borderRadius: 6,
      alignItems: "center",
      justifyContent: "center",
      minHeight: 48,
    },
    buttonDisabled: {
      backgroundColor: colours.idleText,
    },
    buttonText: {
      color: colours.background,
      fontSize: webTextSize(16),
      fontWeight: "bold",
    },
    collectionInfo: {
      flexDirection: "row",
      alignItems: "center",
      marginBottom: 2,
      flexWrap: "wrap",
    },
    collectionLabel: {
      fontSize: webTextSize(16),
      fontWeight: "500",
      marginRight: 8,
      color: colours.text,
    },
    collectionValue: {
      fontSize: webTextSize(16),
      fontWeight: "bold",
      color: colours.text,
    },
    sampleDataBadge: {
      backgroundColor: colours.secondary, // Saffron Gold — highlight badge
      paddingVertical: 4,
      paddingHorizontal: 8,
      borderRadius: 12,
      marginLeft: 8,
    },
    sampleDataText: {
      color: colours.background,
      fontSize: webTextSize(12),
      fontWeight: "bold",
    },
    collectionForm: {
      marginTop: 2,
    },
    input: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 6,
      padding: 12,
      marginBottom: 8,
      fontSize: webTextSize(16),
      backgroundColor: colours.panelBackground,
      color: colours.text,
    },
    syncButtonsContainer: {
      flexDirection: "row",
      justifyContent: "space-between",
    },
    floatingButtonContainer: {
      position: "absolute",
      bottom: 30,
      right: 20,
      left: 20,
      alignItems: "center",
      zIndex: 1000,
    },
    buttonRow: {
      flexDirection: "row",
      gap: 12,
      width: "100%",
      justifyContent: "center",
    },
    floatingActionButton: {
      flex: 1,
      maxWidth: 150,
      ...(Platform.OS !== "web"
        ? {
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.3,
            shadowRadius: 6,
            elevation: 6,
          }
        : null),
    },
    autoSyncBanner: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      backgroundColor: colours.warningBackground,
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderRadius: 8,
      marginTop: 4,
      marginBottom: 2,
    },
    autoSyncBannerText: {
      color: colours.background,
      fontSize: webTextSize(13),
      flex: 1,
      marginRight: 8,
    },
    userStatusBar: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 4,
      paddingVertical: 8,
      marginBottom: 4,
      gap: 6,
    },
    userStatusText: {
      fontSize: webTextSize(13),
      fontWeight: "600",
    },
    userStatusHint: {
      fontSize: webTextSize(13),
      color: colours.idleText,
    },
  });

export default GardenScreen;
