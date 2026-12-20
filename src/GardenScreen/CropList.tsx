import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  View,
  Text,
  StyleSheet,
  Alert,
  Platform,
  ActivityIndicator,
} from "react-native";
import { useNavigation } from "@react-navigation/native";
import type { StackNavigationProp } from "@react-navigation/stack";
import { NotifyRecipientUser, RootStackParamList, Crop } from "../types/types";
import { httpsCallable } from "firebase/functions";
import { useGarden } from "../context/garden/GardenContext";
import { useCrop } from "../context/crop/CropContext";
import {
  CropIndexEntry,
  cropToIndexEntry,
} from "../context/garden/GardenTypes";
import { SavedCropsStorage } from "../context/SavedCropsStorage";
import { functions } from "../api/firebase/firebaseConfig";
import { Ionicons } from "@expo/vector-icons";
import RenameModal from "./RenameModal";
import ShareCropModal from "./ShareCropModal";
import CropActionModal from "./CropActionModal";
import CropNotifyModal from "./CropNotifyModal";
import ManualCropCreateModal from "./ManualCropCreateModal";

import { useTheme } from "../context/ThemeContext";
import { lightColours } from "../styles/colours";
import CropGroupSection from "./CropGroupSection";
import CropGallery from "./CropGallery";
import type { CropItemsProps } from "./CropGallery";
import CropRowList from "./CropRow";
import CropDisplayToolbar from "./CropDisplayToolbar";
import {
  EMPTY_CROP_FILTERS,
  filterCrops,
  getCreatorName,
  getCropType,
  getSortOption,
  groupCrops,
  hasActiveFilters,
  sortCrops,
} from "./cropDisplay";
import type {
  CropFilters,
  GardenCropDisplay,
  GardenSortKey,
} from "./cropDisplay";
import Panel from "../components/Panel";
import RefreshToast from "../components/RefreshToast";
import Button from "../components/Button";
import { useSettings } from "../context/EndpointSettings";
import { useUser } from "../context/UserContext";
import { fetchGardensFromDatabase } from "../api/gardens";
import { fetchUsers } from "../api/auth";
import { transferCropsRemote } from "../api/cropTransfer";
import { CombinedGarden, combineGardens } from "../utils/combineGardens";
import { useCropRefresh } from "../hooks/useCropRefresh";

const NOTIFY_SHARE_BASE_URL = "https://collectionparadise.app";

const CropList: React.FC<{
  selectedCropIds: Set<string>;
  isSelectionMode: boolean;
  isSyncing?: boolean;
  onSelectionChange: (
    selectedIds: Set<string>,
    isSelectionMode: boolean,
  ) => void;
}> = ({
  selectedCropIds,
  isSelectionMode,
  isSyncing = false,
  onSelectionChange,
}) => {
  const navigation = useNavigation<StackNavigationProp<RootStackParamList>>();

  // New context: garden index (CropIndexEntry[]) and crop lifecycle
  const {
    activeCropIndex,
    activeGardenId,
    activeGarden,
    gardens,
    isLoading,
    softDeleteCrop,
    moveCrop,
    copyCrop,
    upsertCropEntry,
  } = useGarden();
  const {
    crop: activeLoadedCrop,
    createAndLoadCrop,
    updateCropMeta,
  } = useCrop();
  const { serverlessUrl } = useSettings();
  const { user } = useUser();
  const {
    refresh: refreshCropFromCriteria,
    isRefreshing: isCropRefreshing,
    refreshNotice,
  } = useCropRefresh();

  // Values derived from GardenContext (previously sourced from SavedCrops)
  const collectionDisplayNames = Object.fromEntries(
    gardens.map((g) => [g.id, g.name]),
  );
  const collectionName = activeGarden?.name ?? activeGardenId ?? "";

  const [isCreatingCrop, setIsCreatingCrop] = useState(false);
  const [isManualCropModalVisible, setIsManualCropModalVisible] =
    useState(false);

  // Original CropList state
  const [actionModalVisible, setActionModalVisible] = useState(false);
  const [selectedCrop, setSelectedCrop] = useState<Crop | null>(null);

  // Rename modal state - simplified for RenameModal
  const [isRenameModalVisible, setIsRenameModalVisible] = useState(false);
  const [renamingCropId, setRenamingCropId] = useState("");

  // Move modal state (separate from share modal)
  const [isMoveModalVisible, setIsMoveModalVisible] = useState(false);
  const [cropToMove, setCropToMove] = useState<Crop | null>(null);
  const [moveTargetGarden, setMoveTargetGarden] = useState("");
  const [moveShareMode, setMoveShareMode] = useState<"copy" | "move">("move");

  // Combined gardens state for ShareCropModal (local + remote)
  const [combinedGardens, setCombinedGardens] = useState<CombinedGarden[]>([]);
  const [isLoadingGardens, setIsLoadingGardens] = useState(false);

  // Notify modal state
  const [isNotifyModalVisible, setIsNotifyModalVisible] = useState(false);
  const [notifyCrop, setNotifyCrop] = useState<Crop | null>(null);
  const [isSendingNotify, setIsSendingNotify] = useState(false);
  const [notifyRecipients, setNotifyRecipients] = useState<
    NotifyRecipientUser[]
  >([]);
  const [isLoadingNotifyRecipients, setIsLoadingNotifyRecipients] =
    useState(false);
  const [notifyRecipientsError, setNotifyRecipientsError] = useState<
    string | null
  >(null);

  // Use theme context instead of useColorScheme
  const {
    colours,
    gardenViewMode,
    setGardenViewMode,
    gardenCropDisplay,
    setGardenCropDisplay,
    displayCreatedBy,
  } = useTheme();
  const themedStyles = styles(colours);

  // Search and filters last for the session only; view, grouping and sort persist.
  const [filters, setFilters] = useState<CropFilters>(EMPTY_CROP_FILTERS);
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(
    new Set(),
  );
  // Kept here (not per view) so failed covers stay hidden when switching views.
  const [failedImageIds, setFailedImageIds] = useState<Set<string>>(new Set());

  // Display uses the new GardenContext index (lightweight CropIndexEntry objects)
  const liveCrops = activeCropIndex;
  const stableCropsRef = useRef<CropIndexEntry[]>(liveCrops);

  useEffect(() => {
    if (!isSyncing) {
      stableCropsRef.current = liveCrops;
    }
  }, [isSyncing, liveCrops]);

  const crops = isSyncing ? stableCropsRef.current : liveCrops;

  // Creator options only make sense when creators are known and the user shows them.
  const showCreatorOptions =
    displayCreatedBy && crops.some((entry) => !!getCreatorName(entry));
  const display: GardenCropDisplay = {
    groupBy:
      gardenCropDisplay.groupBy === "creator" && !showCreatorOptions
        ? "none"
        : gardenCropDisplay.groupBy,
    ...(gardenCropDisplay.sortBy === "creator" && !showCreatorOptions
      ? { sortBy: "edited", sortDirection: "desc" }
      : {
          sortBy: gardenCropDisplay.sortBy,
          sortDirection: gardenCropDisplay.sortDirection,
        }),
  };

  const typeCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const entry of crops) {
      const type = getCropType(entry);
      counts.set(type, (counts.get(type) ?? 0) + 1);
    }
    return [...counts.entries()]
      .map(([type, count]) => ({ type, count }))
      .sort((a, b) => b.count - a.count || a.type.localeCompare(b.type));
  }, [crops]);
  const unsyncedCount = crops.filter((entry) => entry.isDirty === true).length;

  // Ignore type filters for types no longer in the garden, so nothing is hidden by a stale chip.
  const activeFilters: CropFilters = {
    ...filters,
    types: new Set(
      [...filters.types].filter((type) =>
        typeCounts.some((count) => count.type === type),
      ),
    ),
    unsyncedOnly: filters.unsyncedOnly && unsyncedCount > 0,
  };
  const filtersActive = hasActiveFilters(activeFilters);

  const visibleCrops = useMemo(
    () =>
      sortCrops(
        filterCrops(crops, activeFilters),
        display.sortBy,
        display.sortDirection,
      ),
    // activeFilters is rebuilt each render; its inputs are listed instead.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      crops,
      filters,
      typeCounts,
      unsyncedCount,
      display.sortBy,
      display.sortDirection,
    ],
  );
  const groups = groupCrops(
    visibleCrops,
    display.groupBy,
    display.sortBy,
    display.sortDirection,
  );

  const handleSortPress = (key: GardenSortKey) => {
    if (key === display.sortBy) {
      void setGardenCropDisplay({
        sortBy: key,
        sortDirection: display.sortDirection === "asc" ? "desc" : "asc",
      });
    } else {
      void setGardenCropDisplay({
        sortBy: key,
        sortDirection: getSortOption(key).defaultDirection,
      });
    }
  };

  const toggleType = (type: string) =>
    setFilters((prev) => {
      const types = new Set(prev.types);
      if (types.has(type)) types.delete(type);
      else types.add(type);
      return { ...prev, types };
    });

  const toggleGroup = (key: string) =>
    setCollapsedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const handleImageError = useCallback((cropId: string) => {
    setFailedImageIds((prev) =>
      prev.has(cropId) ? prev : new Set(prev).add(cropId),
    );
  }, []);

  // Handle item press to show action modal
  const handleItemPress = async (entry: CropIndexEntry) => {
    if (isSelectionMode) {
      handleCropSelection(entry);
      return;
    }

    // Load the full crop (with books) from SQLite on demand
    // (loadCropById works on native and web, so there is no need to fall back
    // to loading every crop in the garden.)
    const fullCrop: Crop | null = await SavedCropsStorage.loadCropById(
      entry.id,
      activeGardenId ?? "Demo",
    );
    if (fullCrop) {
      setSelectedCrop(fullCrop);
      setActionModalVisible(true);
    }
  };

  // Handle long press to enter selection mode
  const handleLongPress = (entry: CropIndexEntry) => {
    if (!isSelectionMode) {
      onSelectionChange(new Set([entry.id]), true);
    }
  };

  // Handle crop selection/deselection
  const handleCropSelection = (entry: CropIndexEntry) => {
    if (!isSelectionMode) return;

    const newSelectedIds = new Set(selectedCropIds);
    if (newSelectedIds.has(entry.id)) {
      newSelectedIds.delete(entry.id);
    } else {
      newSelectedIds.add(entry.id);
    }

    // Exit selection mode if no crops are selected
    const newIsSelectionMode = newSelectedIds.size > 0;
    onSelectionChange(newSelectedIds, newIsSelectionMode);
  };

  const handleExportCrop = (crop: Crop | null) => {
    if (!crop) return;
    navigation.navigate("ExportScreen", { cropId: crop.id });
  };

  const handleOpenNotifyModal = (crop: Crop) => {
    setNotifyCrop(crop);
    setIsNotifyModalVisible(true);
    void loadNotifyRecipients();
  };

  const handleCloseNotifyModal = () => {
    if (isSendingNotify) return;
    setIsNotifyModalVisible(false);
    setNotifyCrop(null);
  };

  const loadNotifyRecipients = async () => {
    if (!serverlessUrl) {
      setNotifyRecipients([]);
      setNotifyRecipientsError("No server URL configured.");
      return;
    }

    setIsLoadingNotifyRecipients(true);
    setNotifyRecipientsError(null);

    try {
      const users = await fetchUsers(serverlessUrl);
      const currentUserId = user?.userId;
      const currentUserEmail = user?.username?.toLowerCase();

      const filtered = users.filter((entry) => {
        if (currentUserId && entry.userId === currentUserId) {
          return false;
        }
        if (
          currentUserEmail &&
          entry.email.toLowerCase() === currentUserEmail
        ) {
          return false;
        }
        return true;
      });

      setNotifyRecipients(filtered);
    } catch (error) {
      console.error("[CropList] Failed to load users for notify modal:", error);
      setNotifyRecipients([]);
      setNotifyRecipientsError(
        error instanceof Error
          ? error.message
          : "Failed to load users. Please try again.",
      );
    } finally {
      setIsLoadingNotifyRecipients(false);
    }
  };

  const notifyCropUrl =
    notifyCrop?.id && activeGardenId
      ? `${NOTIFY_SHARE_BASE_URL}/share/${encodeURIComponent(activeGardenId)}/${encodeURIComponent(notifyCrop.id)}`
      : `${NOTIFY_SHARE_BASE_URL}`;

  const handleSendNotify = async (payload: {
    email: string;
    subject: string;
    body: string;
  }) => {
    if (!notifyCrop) return;
    const emailAddress = payload.email.trim();
    const subject = payload.subject.trim();
    const body = payload.body.trim();

    if (!emailAddress) {
      Alert.alert("Invalid Email", "Please enter a valid email address.");
      return;
    }

    if (!emailAddress.includes("@")) {
      Alert.alert("Invalid Email", "Please enter a valid email address.");
      return;
    }

    if (!subject || !body) {
      Alert.alert(
        "Missing Content",
        "Subject and message are required before sending.",
      );
      return;
    }

    const gardenName = activeGarden?.name ?? activeGardenId ?? "Garden";
    setIsSendingNotify(true);

    try {
      const sendNotifyPromise = httpsCallable(
        functions,
        "sendCropNotifyEmail",
      )({
        email: emailAddress,
        cropName: notifyCrop.name,
        gardenName,
        subject,
        body,
      });
      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(
          () => reject(new Error("Firebase function timed out")),
          60000,
        ),
      );

      await Promise.race([sendNotifyPromise, timeoutPromise]);

      Alert.alert(
        "Notification Sent",
        `A crop notification has been sent to ${emailAddress}.`,
      );
      setIsNotifyModalVisible(false);
      setNotifyCrop(null);
    } catch (error) {
      console.error("[CropList] Failed to send crop notification:", error);
      const errorMsg =
        error instanceof Error ? error.message : "Unknown error occurred";
      Alert.alert("Notify Failed", `Failed to send notification: ${errorMsg}`);
    } finally {
      setIsSendingNotify(false);
    }
  };

  const handleNotifyOnly = async (email: string) => {
    if (!notifyCrop) return;

    const notifyTarget = email.trim();

    setIsSendingNotify(true);
    try {
      const gardenId = activeGardenId ?? "Demo";
      const loaded = await SavedCropsStorage.loadCropById(
        notifyCrop.id,
        gardenId,
      );

      if (!loaded) {
        throw new Error(
          `Crop ${notifyCrop.id} not found for notify target update.`,
        );
      }

      const now = new Date().toISOString();
      const updatedCrop: Crop = {
        ...loaded,
        notifiedTarget: notifyTarget,
        isDirty: true,
        lastEdited: now,
      };

      await SavedCropsStorage.saveCrop(updatedCrop, gardenId, true);
      upsertCropEntry(cropToIndexEntry(updatedCrop));

      if (activeLoadedCrop?.id === notifyCrop.id) {
        updateCropMeta({ notifiedTarget: notifyTarget });
      }

      setIsNotifyModalVisible(false);
      setNotifyCrop(null);
    } catch (error) {
      console.error("[CropList] Failed to save notify target:", error);
      const errorMsg =
        error instanceof Error ? error.message : "Unknown error occurred";
      Alert.alert(
        "Notify Target Failed",
        `Failed to save notify target: ${errorMsg}`,
      );
    } finally {
      setIsSendingNotify(false);
    }
  };

  // Close the action modal
  const closeActionModal = () => {
    setActionModalVisible(false);
    setSelectedCrop(null);
  };

  // Close the action modal first (the mode prompt is another modal), then refresh.
  const handleRefreshCrop = async (crop: Crop) => {
    closeActionModal();
    await new Promise((resolve) =>
      setTimeout(resolve, Platform.OS === "ios" ? 400 : 0),
    );
    await refreshCropFromCriteria(crop.id, crop.name);
  };

  // Move modal handler (uses soft delete)
  const handleOpenMoveModal = async (crop: Crop) => {
    setCropToMove(crop);
    setMoveTargetGarden("");
    setMoveShareMode("move"); // reset to move each time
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
      console.error("[CropList] Error fetching remote gardens:", error);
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

  const handleCreateNewCrop = () => {
    if (isCreatingCrop) return;
    setIsManualCropModalVisible(true);
  };

  const handleCreateEmptyCrop = async () => {
    try {
      setIsManualCropModalVisible(false);
      setIsCreatingCrop(true);

      // Create a new crop via the new context (writes to SQLite + updates GardenContext index)
      const newCrop = await createAndLoadCrop(
        activeGardenId ?? "Demo",
        "New Crop",
      );

      // Navigate to the edit screen using cropId
      navigation.navigate("Harvest", {
        cropId: newCrop.id,
      });
    } catch (error) {
      console.error("Failed to create new crop:", error);
    } finally {
      setIsCreatingCrop(false);
    }
  };

  const handleCreateFromDisplay = () => {
    if (isCreatingCrop) return;
    setIsManualCropModalVisible(false);
    navigation.navigate("MainTabs", {
      screen: "Shelf",
    });
  };

  const handleCreateFromAcquisitionsList = () => {
    if (isCreatingCrop) return;
    setIsManualCropModalVisible(false);
    navigation.navigate("MainTabs", {
      screen: "Acquisition",
    });
  };

  const handleCultivate = () => {
    if (isCreatingCrop) return;
    setIsManualCropModalVisible(false);
    navigation.navigate("MainTabs", {
      screen: "Cultivate",
    });
  };

  // Rename modal handlers
  const handleOpenRenameModal = (crop: Crop) => {
    console.log("Opening rename modal for crop:", crop.name);
    setRenamingCropId(crop.id);
    setIsRenameModalVisible(true);
  };

  // Handle delete list with confirmation
  const handleDeleteCrop = (id: string, name: string) => {
    if (Platform.OS === "web") {
      if (window.confirm(`Are you sure you want to delete "${name}"?`)) {
        softDeleteCrop(id);
      }
    } else {
      Alert.alert(
        "\u26A0\uFE0F Delete Crop",
        `Are you sure you want to delete "${name}"? You can sync to finalize the deletion.`,
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Delete",
            style: "destructive",
            onPress: () => softDeleteCrop(id),
          },
        ],
      );
    }
  };

  // Close the rename modal
  const handleCloseRenameModal = () => {
    setIsRenameModalVisible(false);
    setRenamingCropId("");
  };

  // Move/copy a single crop to another garden.
  // Always uses the local moveCrop/copyCrop path — no server API call.
  //
  // moveCrop assigns a new crop ID so the destination row is independent of the
  // source tombstone.  Auto-sync propagates both the deletion (source garden) and
  // the new creation (target garden) to the server without any immediate API call
  // here.  This avoids the race where the sync cleanup fires between the remote
  // transfer and the local write, permanently deleting the crop before it appears
  // in the target garden.
  const handleMoveList = async () => {
    if (!cropToMove || !moveTargetGarden) {
      Alert.alert("Selection Required", "Please select a target garden.");
      return;
    }

    try {
      const targetGarden = combinedGardens.find(
        (g) => g.id === moveTargetGarden,
      );
      const targetGardenName = targetGarden?.name || moveTargetGarden;

      if (moveShareMode === "copy") {
        await copyCrop(cropToMove.id, moveTargetGarden);
      } else {
        await moveCrop(cropToMove.id, moveTargetGarden);
      }

      const action = moveShareMode === "copy" ? "Copied" : "Moved";
      Alert.alert(
        "Success",
        `${action} "${cropToMove.name}" to "${targetGardenName}".`,
      );

      setIsMoveModalVisible(false);
      setCropToMove(null);
      setMoveTargetGarden("");
    } catch (error) {
      console.error("Error moving/copying crop:", error);
      Alert.alert("Error", "Failed to move/copy the crop. Please try again.");
    }
  };

  // Total count of crops
  const totalCrops = crops.length;

  const headerSummary = isLoading
    ? "Loading your garden..."
    : totalCrops === 0
      ? "No crops saved yet"
      : filtersActive
        ? `${visibleCrops.length} of ${totalCrops} crops shown`
        : `${totalCrops} crop${totalCrops === 1 ? "" : "s"} in your garden`;

  const itemProps = (
    cropsToShow: typeof visibleCrops,
    showType: boolean,
  ): CropItemsProps => ({
    crops: cropsToShow,
    sortKey: display.sortBy,
    showType,
    showCreator:
      showCreatorOptions &&
      (display.sortBy === "creator" || display.groupBy === "creator"),
    failedImageIds,
    onImageError: handleImageError,
    onItemPress: handleItemPress,
    onLongPress: handleLongPress,
    isSelectionMode,
    selectedCropIds,
    isCropRefreshing,
    onRefreshPress: (entry) =>
      void refreshCropFromCriteria(entry.id, entry.name),
  });

  const renderCrops = (cropsToShow: typeof visibleCrops, showType: boolean) =>
    gardenViewMode === "gallery" ? (
      <CropGallery {...itemProps(cropsToShow, showType)} />
    ) : (
      <CropRowList
        {...itemProps(cropsToShow, showType)}
        sortDirection={display.sortDirection}
        onSortPress={handleSortPress}
      />
    );

  return (
    <Panel
      title="Saved Crops"
      summary={headerSummary}
      headerAdornment={
        <Ionicons
          name="flower"
          size={20}
          color={colours.icon}
          style={themedStyles.cropsIcon}
        />
      }
      headerActions={
        <>
          <Button
            label={isCreatingCrop ? undefined : "Create Manual Crop"}
            accessibilityLabel="Create Manual Crop"
            icon="add-circle"
            variant="primary"
            size="sm"
            loading={isCreatingCrop}
            onPress={handleCreateNewCrop}
            disabled={isCreatingCrop}
          />
        </>
      }
    >
      <View
        style={[
          themedStyles.listBody,
          Platform.OS === "web" ? ({ touchAction: "pan-y" } as any) : {},
          { pointerEvents: "box-none" },
        ]}
      >
        {isLoading ? (
          <View style={themedStyles.loadingContainer}>
            <ActivityIndicator size="large" color={colours.text} />
          </View>
        ) : totalCrops === 0 ? (
          <View style={themedStyles.emptyListContainer}>
            <Ionicons
              name="leaf-outline"
              size={48}
              color={colours.text}
              style={themedStyles.emptyIcon}
            />
            <Text style={themedStyles.emptyListText}>Your garden is empty</Text>
            <Text style={themedStyles.emptyListSubtext}>
              Search for items in the library collection and save your results,
              or create a manual crop to get started.
            </Text>
          </View>
        ) : (
          <View style={themedStyles.groupsContainer}>
            <CropDisplayToolbar
              query={filters.query}
              onQueryChange={(query) =>
                setFilters((prev) => ({ ...prev, query }))
              }
              viewMode={gardenViewMode}
              onViewModeChange={(mode) => void setGardenViewMode(mode)}
              display={display}
              onSortPress={handleSortPress}
              onDisplayChange={(patch) => void setGardenCropDisplay(patch)}
              showCreatorOptions={showCreatorOptions}
              typeCounts={typeCounts}
              selectedTypes={activeFilters.types}
              onToggleType={toggleType}
              unsyncedCount={unsyncedCount}
              unsyncedOnly={activeFilters.unsyncedOnly}
              onToggleUnsynced={() =>
                setFilters((prev) => ({
                  ...prev,
                  unsyncedOnly: !prev.unsyncedOnly,
                }))
              }
              hasFilters={filtersActive}
              onClearFilters={() => setFilters(EMPTY_CROP_FILTERS)}
            />

            {visibleCrops.length === 0 ? (
              <View style={themedStyles.emptyListContainer}>
                <Ionicons
                  name="search-outline"
                  size={40}
                  color={colours.text}
                  style={themedStyles.emptyIcon}
                />
                <Text style={themedStyles.emptyListText}>No crops match</Text>
                <Text style={themedStyles.emptyListSubtext}>
                  Try a different search or turn off some filters.
                </Text>
                <Button
                  label="Clear filters"
                  icon="close"
                  variant="secondary"
                  size="sm"
                  style={themedStyles.clearFiltersButton}
                  onPress={() => setFilters(EMPTY_CROP_FILTERS)}
                />
              </View>
            ) : display.groupBy === "none" ? (
              renderCrops(visibleCrops, true)
            ) : (
              groups.map((group) => (
                <CropGroupSection
                  key={group.key}
                  group={group}
                  collapsed={collapsedGroups.has(group.key)}
                  onToggle={() => toggleGroup(group.key)}
                >
                  {renderCrops(group.crops, group.kind !== "type")}
                </CropGroupSection>
              ))
            )}
          </View>
        )}

        {/* Action modal for the selected crop */}
        <CropActionModal
          visible={actionModalVisible}
          selectedItem={selectedCrop}
          onClose={closeActionModal}
          isGardenLocalOnly={activeGarden?.source === "local"}
          onRename={() => {
            closeActionModal();
            if (selectedCrop) {
              handleOpenRenameModal(selectedCrop);
            }
          }}
          onExport={() => {
            closeActionModal();
            if (selectedCrop) {
              handleExportCrop(selectedCrop);
            }
          }}
          onMove={() => {
            closeActionModal();
            if (selectedCrop) {
              handleOpenMoveModal(selectedCrop);
            }
          }}
          onNotify={() => {
            closeActionModal();
            if (selectedCrop) {
              handleOpenNotifyModal(selectedCrop);
            }
          }}
          onRefresh={() => {
            if (selectedCrop) {
              void handleRefreshCrop(selectedCrop);
            }
          }}
          onDelete={() => {
            closeActionModal();
            if (selectedCrop) {
              handleDeleteCrop(selectedCrop.id, selectedCrop.name);
            }
          }}
        />

        {/* Share Crop to Garden Modal */}
        <ShareCropModal
          visible={isMoveModalVisible}
          selectedList={cropToMove}
          shareMode={moveShareMode}
          setShareMode={setMoveShareMode}
          selectedTargetGarden={moveTargetGarden}
          setSelectedTargetGarden={setMoveTargetGarden}
          gardens={combinedGardens}
          isLoadingGardens={isLoadingGardens}
          currentGardenId={activeGardenId || ""}
          onShareList={handleMoveList}
          onClose={() => {
            setIsMoveModalVisible(false);
            setCropToMove(null);
            setMoveTargetGarden("");
          }}
        />

        <RenameModal
          visible={isRenameModalVisible}
          cropId={renamingCropId}
          onCancel={handleCloseRenameModal}
          title="Crop Settings"
        />

        <CropNotifyModal
          visible={isNotifyModalVisible}
          cropName={notifyCrop?.name ?? "Crop"}
          gardenName={activeGarden?.name ?? activeGardenId ?? "Garden"}
          cropUrl={notifyCropUrl}
          onClose={handleCloseNotifyModal}
          onSubmit={handleSendNotify}
          onNotifyOnly={handleNotifyOnly}
          isLoading={isSendingNotify}
          users={notifyRecipients}
          isLoadingUsers={isLoadingNotifyRecipients}
          usersError={notifyRecipientsError}
          onRetryLoadUsers={loadNotifyRecipients}
        />

        <ManualCropCreateModal
          visible={isManualCropModalVisible}
          isCreatingEmpty={isCreatingCrop}
          onClose={() => setIsManualCropModalVisible(false)}
          onCreateEmpty={handleCreateEmptyCrop}
          onCreateFromDisplay={handleCreateFromDisplay}
          onCreateFromAcquisitionsList={handleCreateFromAcquisitionsList}
          onCultivate={handleCultivate}
        />

        {/* Remove floating button container - it's now in GardenScreen */}
        <RefreshToast message={refreshNotice} />
      </View>
    </Panel>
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

// Move styles into a function that takes colours as argument
const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    listBody: {
      gap: 12,
    },
    cropsIcon: {
      marginRight: 8,
    },
    loadingContainer: {
      padding: 24,
      alignItems: "center",
      justifyContent: "center",
      minHeight: 120,
    },
    emptyListContainer: {
      padding: 32,
      alignItems: "center",
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 8,
      marginBottom: 16,
      backgroundColor: colours.background,
      borderStyle: "dashed",
    },
    emptyIcon: {
      marginBottom: 16,
      opacity: 0.5,
    },
    emptyListText: {
      fontSize: webTextSize(16),
      fontWeight: "600",
      textAlign: "center",
      marginBottom: 8,
      color: colours.text,
    },
    emptyListSubtext: {
      fontSize: webTextSize(14),
      color: colours.text,
      textAlign: "center",
      lineHeight: webLineHeight(20),
      opacity: 0.7,
    },
    groupsContainer: {
      marginTop: 8,
    },
    clearFiltersButton: {
      marginTop: 16,
    },
    // Remove floatingButtonContainer, floatingCancelButton, and floatingButtonText styles
  });

export default CropList;
