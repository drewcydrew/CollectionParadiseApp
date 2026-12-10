import React, { useState } from "react";
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Image,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { lightColours } from "../styles/colours";

// ─── Interfaces ──────────────────────────────────────────────────────────────

interface MetadataChange {
  from: string | undefined;
  to: string | undefined;
}

interface MetadataChanges {
  name?: MetadataChange;
  type?: MetadataChange;
  image?: MetadataChange;
}

interface BookDetail {
  title: string;
  barcode?: string;
}

interface BookChanges {
  added: number;
  updated: number;
  deleted: number;
  skipped?: number; // optional on both sides
}

interface GardenChanges {
  name?: MetadataChange;
  lastModified?: MetadataChange;
}

interface GardenResult {
  name: string;
  operation: "updated" | "created" | "deleted" | "synced";
  metadataChanges?: GardenChanges;
}

interface CropResult {
  name: string;
  operation: string;
  isDeleted: boolean;
  metadataChanges?: MetadataChanges;
  booksAdded?: BookDetail[];
  booksUpdated?: BookDetail[];
  booksDeleted?: BookDetail[];
  booksSkipped?: BookDetail[];
  // Books pulled DOWN from server into local storage
  localBookChanges: BookChanges;
  databaseMetadataChanges?: MetadataChanges;
  // Books pushed UP to remote database
  databaseBookChanges: BookChanges;
  inserted: number;
  updated: number;
  deleted: number;
}

export interface SyncResultDetails {
  type: "upload" | "download" | "sync";
  success: boolean;
  successfulCrops: number;
  skippedCrops: number;
  failedCrops: number;
  totalBooksInserted: number;
  totalBooksUpdated: number;
  totalBooksDeleted: number;
  cropResults: CropResult[];
  unchangedCrops: string[];
  newlyCreatedCrops: string[];
  deletedCrops: string[];
  errors: string[];
  newCount?: number;
  updatedCount?: number;
  existingCount?: number;
  deletedCount?: number;
  downloadResult?: any;
  uploadResult?: any;
  gardensDownloaded?: number;
  gardensUploaded?: number;
  gardensUpdated?: number;
  gardensDeleted?: number;
  gardenConflicts?: number;
  gardenResults?: GardenResult[];
  // Phase-specific crop result lists (populated for type === "sync")
  downloadCropResults?: CropResult[];
  uploadCropResults?: CropResult[];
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
}

interface SyncResultModalContentProps {
  syncResultDetails: SyncResultDetails | null;
  colours: typeof lightColours;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const pluralCrop = (n: number) => String(n) + " crop" + (n === 1 ? "" : "s");

const CollapsibleList: React.FC<{
  label: string;
  items: string[];
  expanded: boolean;
  onToggle: () => void;
  colours: typeof lightColours;
  s: ReturnType<typeof createStyles>;
}> = ({ label, items, expanded, onToggle, colours, s }) => (
  <View style={s.collapsibleSection}>
    <TouchableOpacity style={s.collapsibleHeader} onPress={onToggle}>
      <Text style={s.sectionTitle}>{label}</Text>
      <Ionicons
        name={expanded ? "chevron-up" : "chevron-down"}
        size={20}
        color={colours.text}
      />
    </TouchableOpacity>
    {expanded && (
      <View style={s.collapsibleList}>
        {items.map((name, i) => (
          <Text key={i} style={s.listItem}>
            {"• " + name}
          </Text>
        ))}
      </View>
    )}
  </View>
);

// ─── CropRow ──────────────────────────────────────────────────────────────────

const CropRow: React.FC<{
  crop: CropResult;
  isExpanded: boolean;
  onToggle: () => void;
  colours: typeof lightColours;
  s: ReturnType<typeof createStyles>;
}> = ({ crop, isExpanded, onToggle, colours, s }) => {
  const hasMeta =
    !!crop.metadataChanges &&
    !!(
      crop.metadataChanges.name ||
      crop.metadataChanges.type ||
      crop.metadataChanges.image
    );

  const localAdded = Math.max(0, crop.localBookChanges?.added ?? 0);
  const localUpdated = Math.max(0, crop.localBookChanges?.updated ?? 0);
  const localDeleted = Math.max(0, crop.localBookChanges?.deleted ?? 0);
  const dbAdded = Math.max(0, crop.databaseBookChanges?.added ?? 0);
  const dbUpdated = Math.max(0, crop.databaseBookChanges?.updated ?? 0);
  const dbDeleted = Math.max(0, crop.databaseBookChanges?.deleted ?? 0);

  const hasBookChanges =
    localAdded + localUpdated + localDeleted + dbAdded + dbUpdated + dbDeleted >
    0;
  const hasAnyChanges = hasMeta || hasBookChanges;
  const cropLabel = crop.isDeleted ? crop.name + " [DELETED]" : crop.name;

  // Get the current image URL from metadata changes (if image was updated)
  const imageUrl = crop.metadataChanges?.image?.to;

  // Define stat tile styles
  const statTiles = [
    {
      label: "Added",
      tint: "rgba(46, 125, 50, 0.14)",
      border: "rgba(46, 125, 50, 0.45)",
      text: "#2e7d32",
    },
    {
      label: "Updated",
      tint: "rgba(21, 101, 192, 0.14)",
      border: "rgba(21, 101, 192, 0.45)",
      text: "#1565c0",
    },
    {
      label: "Deleted",
      tint: "rgba(198, 40, 40, 0.14)",
      border: "rgba(198, 40, 40, 0.45)",
      text: "#c62828",
    },
  ];

  return (
    <View style={s.cropCard}>
      <TouchableOpacity
        onPress={onToggle}
        disabled={!hasAnyChanges}
        activeOpacity={0.7}
      >
        <View style={s.cropCardHeader}>
          <Text style={s.cropName} numberOfLines={1}>
            {cropLabel}
          </Text>
          {hasAnyChanges && (
            <Ionicons
              name={isExpanded ? "chevron-up" : "chevron-down"}
              size={18}
              color={colours.text}
            />
          )}
        </View>
        <Text style={s.cropOperation}>{crop.operation}</Text>
      </TouchableOpacity>

      {isExpanded && hasAnyChanges && (
        <View style={s.cropDetails}>
          <View style={s.syncPanelsRow}>
            {/* LOCAL panel */}
            <View style={s.syncPanel}>
              <Text style={s.syncPanelTitle}>ON DEVICE</Text>

              {/* Show metadata changes */}
              {hasMeta && crop.metadataChanges && (
                <>
                  {crop.metadataChanges.name && (
                    <View style={s.metaBlock}>
                      <Text style={s.metaLabel}>Name</Text>
                      <Text style={s.metaValue} numberOfLines={1}>
                        {crop.metadataChanges.name.to}
                      </Text>
                    </View>
                  )}

                  {crop.metadataChanges.type && (
                    <View style={s.metaBlock}>
                      <Text style={s.metaLabel}>Type</Text>
                      <Text style={s.metaValue} numberOfLines={1}>
                        {crop.metadataChanges.type.to}
                      </Text>
                    </View>
                  )}

                  {crop.metadataChanges.image && imageUrl && (
                    <View style={s.thumbnailWrap}>
                      <Image
                        source={{ uri: imageUrl }}
                        style={s.thumbnail}
                        resizeMode="cover"
                      />
                    </View>
                  )}
                </>
              )}

              {/* Show book stats */}
              <View style={s.statsRow}>
                {statTiles.map((tile) => {
                  const value =
                    tile.label === "Added"
                      ? localAdded
                      : tile.label === "Updated"
                        ? localUpdated
                        : localDeleted;

                  return (
                    <View
                      key={`local-${tile.label}`}
                      style={[
                        s.statCard,
                        {
                          backgroundColor: tile.tint,
                          borderColor: tile.border,
                        },
                      ]}
                    >
                      <Text style={[s.statLabel, { color: tile.text }]}>
                        {tile.label}
                      </Text>
                      <Text style={s.statValue}>{value}</Text>
                    </View>
                  );
                })}
              </View>
            </View>

            {/* DATABASE panel */}
            <View style={s.syncPanel}>
              <Text style={s.syncPanelTitle}>ON SERVER</Text>

              {/* Show metadata changes */}
              {hasMeta && crop.metadataChanges && (
                <>
                  {crop.metadataChanges.name && (
                    <View style={s.metaBlock}>
                      <Text style={s.metaLabel}>Name</Text>
                      <Text style={s.metaValue} numberOfLines={1}>
                        {crop.metadataChanges.name.to}
                      </Text>
                    </View>
                  )}

                  {crop.metadataChanges.type && (
                    <View style={s.metaBlock}>
                      <Text style={s.metaLabel}>Type</Text>
                      <Text style={s.metaValue} numberOfLines={1}>
                        {crop.metadataChanges.type.to}
                      </Text>
                    </View>
                  )}

                  {crop.metadataChanges.image && imageUrl && (
                    <View style={s.thumbnailWrap}>
                      <Image
                        source={{ uri: imageUrl }}
                        style={s.thumbnail}
                        resizeMode="cover"
                      />
                    </View>
                  )}
                </>
              )}

              {/* Show book stats */}
              <View style={s.statsRow}>
                {statTiles.map((tile) => {
                  const value =
                    tile.label === "Added"
                      ? dbAdded
                      : tile.label === "Updated"
                        ? dbUpdated
                        : dbDeleted;

                  return (
                    <View
                      key={`db-${tile.label}`}
                      style={[
                        s.statCard,
                        {
                          backgroundColor: tile.tint,
                          borderColor: tile.border,
                        },
                      ]}
                    >
                      <Text style={[s.statLabel, { color: tile.text }]}>
                        {tile.label}
                      </Text>
                      <Text style={s.statValue}>{value}</Text>
                    </View>
                  );
                })}
              </View>
            </View>
          </View>
        </View>
      )}
    </View>
  );
};

// ─── CropPanels ──────────────────────────────────────────────────────────────

interface PanelProps {
  details: SyncResultDetails;
  mode: "upload" | "download";
  title?: string;
  colours: typeof lightColours;
  s: ReturnType<typeof createStyles>;
  panelId: string; // Unique ID for this panel (e.g., "upload" or "download")
}

const CropPanels: React.FC<PanelProps> = ({
  details,
  mode,
  title,
  colours,
  s,
  panelId,
}) => {
  // Local state for this panel's expansion
  const [expandedCropKeys, setExpandedCropKeys] = useState<Set<string>>(
    new Set(),
  );
  const [unchangedExpanded, setUnchangedExpanded] = useState(false);
  const [deletedExpanded, setDeletedExpanded] = useState(false);
  const [newlyCreatedExpanded, setNewlyCreatedExpanded] = useState(false);

  const toggleCropExpansion = (cropKey: string) => {
    setExpandedCropKeys((prev) => {
      const next = new Set(prev);
      if (next.has(cropKey)) {
        next.delete(cropKey);
      } else {
        next.add(cropKey);
      }
      return next;
    });
  };

  const isDownloadMode = mode === "download";
  const cropResults = details.cropResults ?? [];
  const newlyCreated = details.newlyCreatedCrops ?? [];
  const deleted = details.deletedCrops ?? [];
  const unchanged = details.unchangedCrops ?? [];

  const newlyCreatedSet = new Set(newlyCreated);
  const deletedSet = new Set([
    ...deleted,
    ...cropResults.filter((c) => c.isDeleted).map((c) => c.name),
  ]);
  const updatedCrops = cropResults.filter(
    (c) => !c.isDeleted && !newlyCreatedSet.has(c.name),
  );
  const filteredUnchanged = unchanged.filter((n) => !deletedSet.has(n));

  return (
    <View>
      {!!title && (
        <Text style={[s.sectionTitle, { marginTop: 16 }]}>{title}</Text>
      )}

      {updatedCrops.length > 0 && (
        <View style={s.section}>
          <Text style={s.sectionTitle}>
            {"Updated Crops (" + String(updatedCrops.length) + ")"}
          </Text>
          {updatedCrops.map((crop, i) => {
            const cropKey = `${panelId}-${crop.name}-${i}`;
            return (
              <CropRow
                key={cropKey}
                crop={crop}
                isExpanded={expandedCropKeys.has(cropKey)}
                onToggle={() => toggleCropExpansion(cropKey)}
                colours={colours}
                s={s}
              />
            );
          })}
        </View>
      )}

      {newlyCreated.length > 0 && (
        <CollapsibleList
          label={
            pluralCrop(newlyCreated.length) +
            " " +
            (isDownloadMode ? "added" : "created")
          }
          items={newlyCreated}
          expanded={newlyCreatedExpanded}
          onToggle={() => setNewlyCreatedExpanded(!newlyCreatedExpanded)}
          colours={colours}
          s={s}
        />
      )}

      {deleted.length > 0 && (
        <CollapsibleList
          label={
            pluralCrop(deleted.length) +
            " " +
            (isDownloadMode ? "removed" : "deleted")
          }
          items={deleted}
          expanded={deletedExpanded}
          onToggle={() => setDeletedExpanded(!deletedExpanded)}
          colours={colours}
          s={s}
        />
      )}

      {filteredUnchanged.length > 0 && (
        <CollapsibleList
          label={pluralCrop(filteredUnchanged.length) + " unchanged"}
          items={filteredUnchanged}
          expanded={unchangedExpanded}
          onToggle={() => setUnchangedExpanded(!unchangedExpanded)}
          colours={colours}
          s={s}
        />
      )}
    </View>
  );
};

// ─── Main component ──────────────────────────────────────────────────────────

export const SyncResultModalContent: React.FC<SyncResultModalContentProps> = ({
  syncResultDetails,
  colours,
}) => {
  const s = createStyles(colours);
  if (!syncResultDetails) return null;

  const { type, errors = [] } = syncResultDetails;
  const isDownload = type === "download";
  const isCombinedSync = type === "sync";
  const isUpload = type === "upload";

  const downloadResult = syncResultDetails.downloadResult;
  const uploadResult = syncResultDetails.uploadResult;

  const hasGardenChanges =
    (syncResultDetails.gardensDownloaded ?? 0) > 0 ||
    (syncResultDetails.gardensUploaded ?? 0) > 0 ||
    (syncResultDetails.gardensUpdated ?? 0) > 0 ||
    (syncResultDetails.gardensDeleted ?? 0) > 0 ||
    (syncResultDetails.gardenConflicts ?? 0) > 0;

  const showGardenSection = !isUpload && hasGardenChanges;

  const allErrors = isCombinedSync
    ? [...(downloadResult?.errors ?? []), ...(uploadResult?.errors ?? [])]
    : errors;

  const newCount = syncResultDetails.newCount ?? 0;
  const updatedCount = syncResultDetails.updatedCount ?? 0;
  const existingCount = syncResultDetails.existingCount ?? 0;
  const deletedCount = syncResultDetails.deletedCount ?? 0;
  const allInSync = newCount === 0 && updatedCount === 0 && deletedCount === 0;

  return (
    <ScrollView style={s.scroll}>
      {/* Download summary */}
      {isDownload && (
        <View style={s.section}>
          <Text style={s.sectionTitle}>{"Download Summary"}</Text>
          {newCount > 0 && (
            <Text style={s.statLine}>{"✓ New: " + String(newCount)}</Text>
          )}
          {updatedCount > 0 && (
            <Text style={s.statLine}>
              {"⟳ Updated: " + String(updatedCount)}
            </Text>
          )}
          {existingCount > 0 && (
            <Text style={s.statLine}>
              {"= Unchanged: " + String(existingCount)}
            </Text>
          )}
          {deletedCount > 0 && (
            <Text style={s.statLine}>
              {"✗ Deleted: " + String(deletedCount)}
            </Text>
          )}
          {allInSync && (
            <Text style={s.statLine}>{"All crops are up to date."}</Text>
          )}
        </View>
      )}

      {/* Garden changes */}
      {showGardenSection && (
        <View style={s.section}>
          <Text style={s.sectionTitle}>{"Garden Changes"}</Text>
          {(syncResultDetails.gardensUploaded ?? 0) > 0 && (
            <Text style={s.statLine}>
              {"✓ Uploaded: " + String(syncResultDetails.gardensUploaded)}
            </Text>
          )}
          {(syncResultDetails.gardensDownloaded ?? 0) > 0 && (
            <Text style={s.statLine}>
              {"↓ Downloaded: " + String(syncResultDetails.gardensDownloaded)}
            </Text>
          )}
          {(syncResultDetails.gardensUpdated ?? 0) > 0 && (
            <Text style={s.statLine}>
              {"⟳ Updated: " + String(syncResultDetails.gardensUpdated)}
            </Text>
          )}
          {(syncResultDetails.gardensDeleted ?? 0) > 0 && (
            <Text style={s.statLine}>
              {"✗ Deleted: " + String(syncResultDetails.gardensDeleted)}
            </Text>
          )}
          {(syncResultDetails.gardenConflicts ?? 0) > 0 && (
            <Text style={[s.statLine, { color: colours.warning }]}>
              {"⚠ Conflicts: " + String(syncResultDetails.gardenConflicts)}
            </Text>
          )}
          {(syncResultDetails.gardenResults ?? []).map((garden, i) => (
            <View key={"garden-" + String(i)} style={s.cropCard}>
              <Text style={s.cropName}>{garden.name}</Text>
              <Text style={s.cropOperation}>{garden.operation}</Text>
              {garden.metadataChanges?.name && (
                <Text style={s.detailLine}>
                  {"Name: " +
                    (garden.metadataChanges.name.from ?? "") +
                    " → " +
                    (garden.metadataChanges.name.to ?? "")}
                </Text>
              )}
            </View>
          ))}
        </View>
      )}

      {/* Crop panels */}
      {isCombinedSync ? (
        // Two-section layout: Device Changes (download) and Server Changes (upload)
        <>
          {/* Device Changes section */}
          <View style={s.section}>
            <Text style={s.sectionTitle}>{"Device Changes"}</Text>
            {syncResultDetails.downloadPhase && (
              <View style={s.phaseStats}>
                {syncResultDetails.downloadPhase.newCrops > 0 && (
                  <Text style={s.statLine}>
                    {"✓ " +
                      String(syncResultDetails.downloadPhase.newCrops) +
                      " crop" +
                      (syncResultDetails.downloadPhase.newCrops === 1
                        ? ""
                        : "s") +
                      " added to device"}
                  </Text>
                )}
                {syncResultDetails.downloadPhase.updatedCrops > 0 && (
                  <Text style={s.statLine}>
                    {"⟳ " +
                      String(syncResultDetails.downloadPhase.updatedCrops) +
                      " crop" +
                      (syncResultDetails.downloadPhase.updatedCrops === 1
                        ? ""
                        : "s") +
                      " updated on device"}
                  </Text>
                )}
                {syncResultDetails.downloadPhase.deletedCrops > 0 && (
                  <Text style={s.statLine}>
                    {"✗ " +
                      String(syncResultDetails.downloadPhase.deletedCrops) +
                      " crop" +
                      (syncResultDetails.downloadPhase.deletedCrops === 1
                        ? ""
                        : "s") +
                      " removed from device"}
                  </Text>
                )}
                {syncResultDetails.downloadPhase.booksAdded +
                  syncResultDetails.downloadPhase.booksUpdated +
                  syncResultDetails.downloadPhase.booksDeleted >
                  0 && (
                  <Text style={s.statLine}>
                    {"Books: +" +
                      String(syncResultDetails.downloadPhase.booksAdded) +
                      " updated " +
                      String(syncResultDetails.downloadPhase.booksUpdated) +
                      " removed " +
                      String(syncResultDetails.downloadPhase.booksDeleted)}
                  </Text>
                )}
                {syncResultDetails.downloadPhase.newCrops === 0 &&
                  syncResultDetails.downloadPhase.updatedCrops === 0 &&
                  syncResultDetails.downloadPhase.deletedCrops === 0 && (
                    <Text style={s.statLine}>{"Nothing new from server."}</Text>
                  )}
              </View>
            )}
            {(syncResultDetails.downloadCropResults ?? []).length > 0 && (
              <CropPanels
                details={{
                  ...syncResultDetails,
                  type: "download",
                  cropResults: syncResultDetails.downloadCropResults ?? [],
                  newlyCreatedCrops:
                    syncResultDetails.downloadResult?.newlyCreatedCrops ?? [],
                  deletedCrops:
                    syncResultDetails.downloadResult?.deletedCrops ?? [],
                  unchangedCrops: [],
                }}
                mode="download"
                colours={colours}
                s={s}
                panelId="device"
              />
            )}
          </View>

          {/* Server Changes section */}
          <View style={s.section}>
            <Text style={s.sectionTitle}>{"Server Changes"}</Text>
            {syncResultDetails.uploadPhase && (
              <View style={s.phaseStats}>
                {syncResultDetails.uploadPhase.newCrops > 0 && (
                  <Text style={s.statLine}>
                    {"✓ " +
                      String(syncResultDetails.uploadPhase.newCrops) +
                      " new crop" +
                      (syncResultDetails.uploadPhase.newCrops === 1
                        ? ""
                        : "s") +
                      " uploaded"}
                  </Text>
                )}
                {syncResultDetails.uploadPhase.updatedCrops > 0 && (
                  <Text style={s.statLine}>
                    {"⟳ " +
                      String(syncResultDetails.uploadPhase.updatedCrops) +
                      " crop" +
                      (syncResultDetails.uploadPhase.updatedCrops === 1
                        ? ""
                        : "s") +
                      " updated on server"}
                  </Text>
                )}
                {syncResultDetails.uploadPhase.deletedCrops > 0 && (
                  <Text style={s.statLine}>
                    {"✗ " +
                      String(syncResultDetails.uploadPhase.deletedCrops) +
                      " crop" +
                      (syncResultDetails.uploadPhase.deletedCrops === 1
                        ? ""
                        : "s") +
                      " removed from server"}
                  </Text>
                )}
                {syncResultDetails.uploadPhase.booksInserted +
                  syncResultDetails.uploadPhase.booksUpdated +
                  syncResultDetails.uploadPhase.booksDeleted >
                  0 && (
                  <Text style={s.statLine}>
                    {"Books: +" +
                      String(syncResultDetails.uploadPhase.booksInserted) +
                      " updated " +
                      String(syncResultDetails.uploadPhase.booksUpdated) +
                      " removed " +
                      String(syncResultDetails.uploadPhase.booksDeleted)}
                  </Text>
                )}
                {syncResultDetails.uploadPhase.newCrops === 0 &&
                  syncResultDetails.uploadPhase.updatedCrops === 0 &&
                  syncResultDetails.uploadPhase.deletedCrops === 0 && (
                    <Text style={s.statLine}>{"Nothing to upload."}</Text>
                  )}
              </View>
            )}
            {(syncResultDetails.uploadCropResults ?? []).length > 0 && (
              <CropPanels
                details={{
                  ...syncResultDetails,
                  type: "upload",
                  cropResults: syncResultDetails.uploadCropResults ?? [],
                  newlyCreatedCrops:
                    syncResultDetails.uploadResult?.newlyCreatedCrops ?? [],
                  deletedCrops:
                    syncResultDetails.uploadResult?.deletedCrops ?? [],
                  unchangedCrops: [],
                }}
                mode="upload"
                colours={colours}
                s={s}
                panelId="server"
              />
            )}
          </View>
        </>
      ) : (
        <CropPanels
          details={syncResultDetails}
          mode={isDownload ? "download" : "upload"}
          colours={colours}
          s={s}
          panelId={isDownload ? "download" : "upload"}
        />
      )}

      {/* Errors */}
      {allErrors.length > 0 && (
        <View style={s.errorSection}>
          <Text style={s.errorTitle}>
            {"Errors (" + String(allErrors.length) + ")"}
          </Text>
          {allErrors.slice(0, 5).map((err, i) => (
            <Text key={i} style={s.errorText}>
              {"• " + err}
            </Text>
          ))}
          {allErrors.length > 5 && (
            <Text style={s.errorText}>
              {"... and " + String(allErrors.length - 5) + " more"}
            </Text>
          )}
        </View>
      )}
    </ScrollView>
  );
};

// ─── Styles ───────────────────────────────────────────────────────────────────

const createStyles = (colours: typeof lightColours) =>
  StyleSheet.create({
    scroll: { maxHeight: 500 },
    section: {
      marginTop: 16,
      paddingTop: 16,
      borderTopWidth: 1,
      borderTopColor: colours.border,
    },
    phaseStats: {
      marginBottom: 8,
    },
    sectionTitle: {
      fontSize: 15,
      fontWeight: "600",
      color: colours.text,
      marginBottom: 10,
    },
    statLine: {
      fontSize: 13,
      color: colours.text,
      marginBottom: 4,
    },
    collapsibleSection: {
      marginTop: 12,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colours.border,
      backgroundColor: colours.panelBackground,
      overflow: "hidden",
    },
    collapsibleHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      padding: 12,
      backgroundColor: colours.background,
    },
    collapsibleList: { padding: 12, paddingTop: 8 },
    listItem: {
      fontSize: 13,
      color: colours.text,
      opacity: 0.75,
      marginBottom: 4,
    },
    cropCard: {
      backgroundColor: colours.panelBackground,
      padding: 12,
      borderRadius: 8,
      marginBottom: 8,
      borderWidth: 1,
      borderColor: colours.border,
    },
    cropCardHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 4,
    },
    cropName: {
      fontSize: 14,
      fontWeight: "600",
      color: colours.text,
      flex: 1,
      marginRight: 8,
    },
    cropOperation: {
      fontSize: 12,
      color: colours.idleText,
      fontStyle: "italic",
    },
    cropDetails: {
      marginTop: 12,
      paddingTop: 12,
      borderTopWidth: 1,
      borderTopColor: colours.border,
    },
    // Two-panel layout for LOCAL and DATABASE
    syncPanelsRow: {
      flexDirection: "row",
      gap: 12,
    },
    syncPanel: {
      flex: 1,
      padding: 10,
      backgroundColor: colours.background,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colours.border,
    },
    syncPanelTitle: {
      fontSize: 12,
      fontWeight: "700",
      color: colours.text,
      marginBottom: 8,
      textAlign: "center",
      letterSpacing: 0.5,
    },
    // Metadata display
    metaBlock: {
      marginBottom: 8,
    },
    metaLabel: {
      fontSize: 11,
      color: colours.idleText,
      marginBottom: 2,
      fontWeight: "600",
    },
    metaValue: {
      fontSize: 13,
      color: colours.text,
    },
    // Image thumbnail
    thumbnailWrap: {
      marginTop: 4,
      marginBottom: 8,
      alignItems: "center",
    },
    thumbnail: {
      width: 80,
      height: 80,
      borderRadius: 6,
      borderWidth: 1,
      borderColor: colours.border,
    },
    // Stat cards (Added/Updated/Deleted)
    statsRow: {
      flexDirection: "row",
      gap: 4,
      marginTop: 4,
    },
    statCard: {
      flex: 1,
      padding: 6,
      borderRadius: 6,
      borderWidth: 1,
      alignItems: "center",
    },
    statLabel: {
      fontSize: 10,
      fontWeight: "600",
      marginBottom: 2,
    },
    statValue: {
      fontSize: 16,
      fontWeight: "700",
      color: colours.text,
    },
    // Deprecated styles (no longer used but kept for backwards compatibility)
    detailGroup: { marginBottom: 10 },
    detailGroupTitle: {
      fontSize: 13,
      fontWeight: "600",
      color: colours.text,
      marginBottom: 6,
    },
    detailLine: {
      fontSize: 13,
      color: colours.text,
      lineHeight: 20,
      marginBottom: 2,
    },
    bookGroup: { marginBottom: 8 },
    bookGroupLabel: {
      fontSize: 13,
      fontWeight: "600",
      color: colours.text,
      marginBottom: 4,
    },
    bookItem: {
      fontSize: 12,
      color: colours.text,
      lineHeight: 18,
      marginLeft: 8,
      opacity: 0.85,
    },
    errorSection: {
      marginTop: 16,
      padding: 12,
      backgroundColor: colours.warning + "20",
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colours.warning,
    },
    errorTitle: {
      fontSize: 14,
      fontWeight: "600",
      color: colours.warning,
      marginBottom: 8,
    },
    errorText: { fontSize: 12, color: colours.warning, marginBottom: 4 },
  });

export default SyncResultModalContent;
