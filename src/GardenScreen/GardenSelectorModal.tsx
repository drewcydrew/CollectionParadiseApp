import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  Pressable,
  TouchableOpacity,
  Modal,
  FlatList,
  StyleSheet,
  Alert,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Button, { IconButton } from "../components/Button";
import Badge from "../components/Badge";
import { lightColours } from "../styles/colours";
import { useSavedCrops } from "../context/SavedCrops";
import { useTheme } from "../context/ThemeContext";
import { useUser } from "../context/UserContext";
import { useSettings } from "../context/EndpointSettings";
import { Garden } from "../types/types";
import { useGarden } from "../context/garden/GardenContext";
import {
  fetchGardensFromDatabase,
  mapDatabaseGardenToGardenType,
  upsertGardenToDatabase,
} from "../api/gardens";
import GardenEditModal from "./GardenEditModal";
import GardenDetailsModal from "./GardenDetailsModal";
import { SavedCropsStorage } from "../context/SavedCropsStorage";

interface GardenSelectorModalProps {
  visible: boolean;
  onClose: () => void;
}

type GardenPresence = "localOnly" | "onlineOnly" | "both";

type GardenListEntry =
  | { type: "currentGardenHeader"; key: string; garden: Garden | null }
  | { type: "garden"; key: string; garden: Garden };

type NewGardenDraft = {
  id: string;
  name: string;
  visibility: "private" | "shared";
};

const GardenSelectorModal: React.FC<GardenSelectorModalProps> = ({
  visible,
  onClose,
}) => {
  // Keep useSavedCrops only for verifyGardenPassword (Firebase password feature)
  const { verifyGardenPassword } = useSavedCrops();

  const {
    gardens: localGardens,
    activeGardenId,
    changeGarden: gardenCtxChangeGarden,
    createGarden: gardenCtxCreateGarden,
    renameGarden: gardenCtxRenameGarden,
    deleteGarden: gardenCtxDeleteGarden,
    setGardenVisibility,
  } = useGarden();

  const { user } = useUser();
  const { serverlessUrl } = useSettings();

  // Displayed garden list — merged local + remote
  const [displayGardens, setDisplayGardens] = useState<Garden[]>(localGardens);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadingGardenId, setLoadingGardenId] = useState<string | null>(null);
  const [deletingGardenId, setDeletingGardenId] = useState<string | null>(null);
  const [isCreatingGarden, setIsCreatingGarden] = useState(false);
  const [editingGarden, setEditingGarden] = useState<Garden | null>(null);
  const [newGardenDraft, setNewGardenDraft] = useState<NewGardenDraft | null>(
    null,
  );
  const [detailsGarden, setDetailsGarden] = useState<Garden | null>(null);
  const [hoveredStatusGardenId, setHoveredStatusGardenId] = useState<
    string | null
  >(null);
  const [presenceByGardenId, setPresenceByGardenId] = useState<
    Record<string, GardenPresence>
  >({});

  const isOnlineManagedGarden = (garden: Garden): boolean =>
    garden.storageType === "database" ||
    garden.source === "database" ||
    garden.source === "both";

  const getGardenOwnerId = (garden: Garden): string | undefined =>
    garden.ownedBy ?? garden.createdBy;

  /**
   * Returns true when the current user is allowed to edit/delete this garden.
   * Ownership is determined by garden.ownedBy:
   *   - undefined/null → legacy or anonymous garden → allow (permissive for pre-account data)
   *   - matches current userId → owner → allow
   *   - mismatches → another user's garden → deny
   */
  const canEditGarden = (garden: Garden): boolean => {
    const ownerId = getGardenOwnerId(garden);
    if (!ownerId) return true; // legacy/anonymous — allow
    return ownerId === user?.userId;
  };

  const showOwnershipAlert = (gardenName: string) => {
    const message = `"${gardenName}" is owned by another user. Please contact that garden's owner to request changes.`;
    if (Platform.OS === "web") {
      window.alert(message);
    } else {
      Alert.alert("Not Authorised", message);
    }
  };

  const patchDisplayedGarden = (gardenId: string, updates: Partial<Garden>) => {
    setDisplayGardens((prev) =>
      prev.map((garden) =>
        garden.id === gardenId ? { ...garden, ...updates } : garden,
      ),
    );
    setEditingGarden((prev) =>
      prev?.id === gardenId ? { ...prev, ...updates } : prev,
    );
    setDetailsGarden((prev) =>
      prev?.id === gardenId ? { ...prev, ...updates } : prev,
    );
  };

  const removeDisplayedGarden = (gardenId: string) => {
    setDisplayGardens((prev) =>
      prev.filter((garden) => garden.id !== gardenId),
    );
    setPresenceByGardenId((prev) => {
      if (!(gardenId in prev)) {
        return prev;
      }

      const next = { ...prev };
      delete next[gardenId];
      return next;
    });
    setEditingGarden((prev) => (prev?.id === gardenId ? null : prev));
    setDetailsGarden((prev) => (prev?.id === gardenId ? null : prev));
    setHoveredStatusGardenId((prev) => (prev === gardenId ? null : prev));
  };

  const loadGardens = async () => {
    if (!serverlessUrl) {
      // Enrich local gardens with crop counts from SQLite
      const enriched = await Promise.all(
        localGardens.map(async (garden) => {
          try {
            const index = await SavedCropsStorage.loadCropIndexOnly(garden.id);
            return {
              ...garden,
              cropCount: index.filter((c) => !c.isDeleted).length,
            };
          } catch {
            return garden;
          }
        }),
      );
      setDisplayGardens(enriched);
      const localOnlyPresence: Record<string, GardenPresence> = {};
      localGardens.forEach((garden) => {
        localOnlyPresence[garden.id] = "localOnly";
      });
      setPresenceByGardenId(localOnlyPresence);
      return;
    }
    setIsRefreshing(true);
    try {
      const records = await fetchGardensFromDatabase(
        serverlessUrl,
        false,
        user?.userId,
      );
      const remoteGardens = records.map(mapDatabaseGardenToGardenType);
      // Merge: start with local gardens (includes local-only entries not yet synced),
      // then overlay remote records so remote name/metadata wins for shared gardens.
      const merged = [...localGardens];
      remoteGardens.forEach((remote) => {
        const idx = merged.findIndex((g) => g.id === remote.id);
        if (idx === -1) {
          merged.push(remote);
        } else {
          // Exists in both local SQLite and remote — mark as synced
          merged[idx] = { ...merged[idx], ...remote, source: "both" };
        }
      });

      // Derive source status from local/remote presence, but preserve known
      // synced state from local metadata so private synced gardens are not
      // misclassified as local-only when omitted from remote list responses.
      const localIds = new Set(localGardens.map((garden) => garden.id));
      const remoteIds = new Set(remoteGardens.map((garden) => garden.id));
      const computedPresence: Record<string, GardenPresence> = {};

      merged.forEach((garden) => {
        const inLocal = localIds.has(garden.id);
        const inRemote = remoteIds.has(garden.id);
        if (inLocal && inRemote) {
          computedPresence[garden.id] = "both";
        } else if (inLocal) {
          const wasSyncedLocally =
            garden.source === "both" ||
            garden.source === "database" ||
            Boolean(garden.lastSyncedToDatabase);
          computedPresence[garden.id] = wasSyncedLocally ? "both" : "localOnly";
        } else {
          computedPresence[garden.id] = "onlineOnly";
        }
      });

      // Enrich local-only gardens with crop counts from SQLite
      const enrichedMerged = await Promise.all(
        merged.map(async (garden) => {
          if (computedPresence[garden.id] === "localOnly") {
            try {
              const index = await SavedCropsStorage.loadCropIndexOnly(
                garden.id,
              );
              return {
                ...garden,
                cropCount: index.filter((c) => !c.isDeleted).length,
              };
            } catch {
              return garden;
            }
          }
          return garden;
        }),
      );
      setDisplayGardens(enrichedMerged);
      setPresenceByGardenId(computedPresence);
    } catch (error) {
      console.warn(
        "[GardenSelectorModal] DB fetch failed, using local gardens:",
        error,
      );
      setDisplayGardens(localGardens);
      const localOnlyPresence: Record<string, GardenPresence> = {};
      localGardens.forEach((garden) => {
        localOnlyPresence[garden.id] = "localOnly";
      });
      setPresenceByGardenId(localOnlyPresence);
    } finally {
      setIsRefreshing(false);
    }
  };

  // Fetch gardens when modal becomes visible
  useEffect(() => {
    if (visible) {
      loadGardens();
    }
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep modal content in sync with local context changes while open.
  // This ensures rename/delete operations reflect immediately without closing.
  useEffect(() => {
    if (!visible) {
      return;
    }

    const localById = new Map(
      localGardens.map((garden) => [garden.id, garden]),
    );

    setDisplayGardens((prev) => {
      const merged = prev
        .map((garden) => {
          const local = localById.get(garden.id);
          return local ? { ...garden, ...local } : garden;
        })
        .filter((garden) => {
          if (localById.has(garden.id)) {
            return true;
          }

          return presenceByGardenId[garden.id] === "onlineOnly";
        });

      localGardens.forEach((garden) => {
        if (!merged.some((existing) => existing.id === garden.id)) {
          merged.push(garden);
        }
      });

      return merged;
    });

    setEditingGarden((prev) => {
      if (!prev) {
        return prev;
      }
      return localById.get(prev.id) ?? null;
    });

    setDetailsGarden((prev) => {
      if (!prev) {
        return prev;
      }
      return localById.get(prev.id) ?? prev;
    });
  }, [visible, localGardens, presenceByGardenId]);

  // Handle selecting a garden
  const handleSelectGarden = async (garden: Garden) => {
    try {
      setLoadingGardenId(garden.id);
      await gardenCtxChangeGarden(garden.id, garden.name, {
        intent: "user-switch",
      });
    } catch (error) {
      console.error("Error selecting garden:", error);
      Alert.alert("Error", "Failed to switch gardens. Please try again.");
    } finally {
      setLoadingGardenId(null);
      onClose();
    }
  };

  // Generate a URL-friendly unique ID from a name
  const generateSafeId = (name: string) => {
    const baseId = name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "");
    const timestamp = Date.now().toString().slice(-6);
    const random = Math.floor(Math.random() * 1000)
      .toString()
      .padStart(3, "0");
    return `${baseId}-${timestamp}-${random}`;
  };

  // Start create flow by opening the edit modal with a pre-filled draft name.
  const handleCreateGarden = () => {
    const dateStr = new Date().toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
    const defaultName = `New Garden - ${dateStr}`;
    const uniqueId = generateSafeId(defaultName);
    setNewGardenDraft({
      id: uniqueId,
      name: defaultName,
      visibility: "shared",
    });
  };

  const handleCreateGardenSave = async (payload: {
    name: string;
    isPrivate: boolean;
  }) => {
    if (!newGardenDraft) {
      return;
    }

    setIsCreatingGarden(true);
    const visibility: "private" | "shared" = payload.isPrivate
      ? "private"
      : "shared";

    try {
      await gardenCtxCreateGarden(newGardenDraft.id, payload.name, visibility);
      const didSwitch = await gardenCtxChangeGarden(
        newGardenDraft.id,
        payload.name,
        {
          intent: "user-switch",
        },
      );

      if (!didSwitch) {
        throw new Error("Failed to open the new garden.");
      }

      setNewGardenDraft(null);
      onClose();
    } finally {
      setIsCreatingGarden(false);
    }
  };

  const handleDeleteGarden = async (garden: Garden) => {
    // Don't allow deletion of Demo garden
    if (garden.id === "Demo") {
      if (Platform.OS === "web") {
        window.alert("The Demo garden cannot be deleted.");
      } else {
        Alert.alert("Cannot Delete", "The Demo garden cannot be deleted.");
      }
      return;
    }

    // ── WEB PATH ─────────────────────────────────────────────────────────────
    if (Platform.OS === "web") {
      if (garden.isProtected) {
        const password = window.prompt(
          `Enter password to delete "${garden.name}" garden:`,
        );
        if (password === null) return; // user cancelled
        if (!password.trim()) {
          window.alert("Password is required to delete this garden.");
          return;
        }
        const verified = await verifyGardenPassword(garden.id, password.trim());
        if (!verified) {
          window.alert("Incorrect password.");
          return;
        }
      }

      if (
        !window.confirm(
          `Delete "${garden.name}" garden? This will permanently remove all crops and data and cannot be undone.`,
        )
      ) {
        return;
      }

      try {
        setDeletingGardenId(garden.id);
        const presence = getGardenPresence(garden);
        const isOnlineOnly = presence === "onlineOnly";
        let success = false;

        if (isOnlineOnly && serverlessUrl) {
          const now = new Date().toISOString();
          await upsertGardenToDatabase(
            serverlessUrl,
            garden.id,
            garden.name,
            garden.createdDate,
            now,
            true,
            getGardenOwnerId(garden),
            user?.userId,
          );
          success = true;
        } else {
          success = await gardenCtxDeleteGarden(garden.id);
        }

        if (!success) {
          window.alert(
            "Garden was not deleted online. Please retry when the endpoint is available.",
          );
          await loadGardens();
          return;
        }

        removeDisplayedGarden(garden.id);
        if (isOnlineManagedGarden(garden)) {
          await loadGardens();
        }
      } catch (error) {
        console.error("Error deleting garden:", error);
        window.alert("Failed to delete garden. Please try again.");
        await loadGardens();
      } finally {
        setDeletingGardenId(null);
      }
      return;
    }

    // ── NATIVE PATH ───────────────────────────────────────────────────────────
    if (garden.isProtected) {
      if (Platform.OS === "ios") {
        // Alert.prompt is iOS-only
        Alert.prompt(
          "Password Required",
          `Enter password to delete "${garden.name}" garden:`,
          [
            { text: "Cancel", style: "cancel" },
            {
              text: "Delete",
              style: "destructive",
              onPress: async (password?: string) => {
                const trimmedPassword = password?.trim();
                if (!trimmedPassword) {
                  Alert.alert(
                    "Error",
                    "Password is required to delete this garden.",
                  );
                  return;
                }
                try {
                  const verified = await verifyGardenPassword(
                    garden.id,
                    trimmedPassword,
                  );
                  if (!verified) {
                    Alert.alert("Error", "Incorrect password.");
                    return;
                  }
                  setDeletingGardenId(garden.id);
                  const presence = getGardenPresence(garden);
                  const isOnlineOnly = presence === "onlineOnly";
                  let success = false;

                  if (isOnlineOnly && serverlessUrl) {
                    const now = new Date().toISOString();
                    await upsertGardenToDatabase(
                      serverlessUrl,
                      garden.id,
                      garden.name,
                      garden.createdDate,
                      now,
                      true,
                      getGardenOwnerId(garden),
                      user?.userId,
                    );
                    success = true;
                  } else {
                    success = await gardenCtxDeleteGarden(garden.id);
                  }

                  if (!success) {
                    Alert.alert(
                      "Online Delete Incomplete",
                      "Garden was not deleted online. Please retry when the endpoint is available.",
                    );
                    await loadGardens();
                    return;
                  }

                  removeDisplayedGarden(garden.id);
                  if (isOnlineManagedGarden(garden)) {
                    await loadGardens();
                  }
                } catch (error) {
                  console.error("Error during garden deletion:", error);
                  Alert.alert(
                    "Error",
                    "An error occurred while deleting the garden.",
                  );
                  await loadGardens();
                } finally {
                  setDeletingGardenId(null);
                }
              },
            },
          ],
          "secure-text",
        );
      } else {
        // Android: open GardenEditModal on the delete tab so the user can use
        // the inline password field (Alert.prompt is not available on Android)
        setEditingGarden(garden);
      }
    } else {
      Alert.alert(
        "Delete Garden",
        `Are you sure you want to delete "${garden.name}" garden? This action cannot be undone.`,
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Delete",
            style: "destructive",
            onPress: async () => {
              try {
                setDeletingGardenId(garden.id);
                const presence = getGardenPresence(garden);
                const isOnlineOnly = presence === "onlineOnly";
                let success = false;

                if (isOnlineOnly && serverlessUrl) {
                  const now = new Date().toISOString();
                  await upsertGardenToDatabase(
                    serverlessUrl,
                    garden.id,
                    garden.name,
                    garden.createdDate,
                    now,
                    true,
                    getGardenOwnerId(garden),
                    user?.userId,
                  );
                  success = true;
                } else {
                  success = await gardenCtxDeleteGarden(garden.id);
                }

                if (!success) {
                  Alert.alert(
                    "Online Delete Incomplete",
                    "Garden was not deleted online. Please retry when the endpoint is available.",
                  );
                  await loadGardens();
                  return;
                }

                removeDisplayedGarden(garden.id);
                if (isOnlineManagedGarden(garden)) {
                  await loadGardens();
                }
              } catch (error) {
                console.error("Error deleting garden:", error);
                Alert.alert(
                  "Error",
                  "Failed to delete garden. Please try again.",
                );
                await loadGardens();
              } finally {
                setDeletingGardenId(null);
              }
            },
          },
        ],
      );
    }
  };

  const handleOpenEditGarden = (garden: Garden) => {
    setEditingGarden(garden);
  };

  const handleRenameGarden = async (newName: string) => {
    if (!editingGarden) {
      return;
    }

    const renamedGardenId = editingGarden.id;
    const success = await gardenCtxRenameGarden(editingGarden.id, newName);
    if (success) {
      const now = new Date().toISOString();
      patchDisplayedGarden(renamedGardenId, {
        name: newName,
        lastModified: now,
        lastEditedDate: now,
        isDirty: true,
      });
    }
  };

  const handleDeleteEditedGarden = async () => {
    if (!editingGarden) {
      return false;
    }

    // gardenCtxDeleteGarden handles switching away from active garden internally
    const presence = getGardenPresence(editingGarden);
    const isOnlineOnly = presence === "onlineOnly";
    let success = false;

    if (isOnlineOnly && serverlessUrl) {
      const now = new Date().toISOString();
      await upsertGardenToDatabase(
        serverlessUrl,
        editingGarden.id,
        editingGarden.name,
        editingGarden.createdDate,
        now,
        true,
        getGardenOwnerId(editingGarden),
        user?.userId,
      );
      success = true;
    } else {
      success = await gardenCtxDeleteGarden(editingGarden.id);
    }

    if (success) {
      removeDisplayedGarden(editingGarden.id);
      if (isOnlineManagedGarden(editingGarden)) {
        await loadGardens();
      }
      setEditingGarden(null);
    } else {
      await loadGardens();
    }

    return success;
  };

  // Derived: active garden pinned at top, others listed below
  const activeGarden =
    displayGardens.find((g) => g.id === activeGardenId) ?? null;
  const otherGardens = displayGardens.filter((g) => g.id !== activeGardenId);

  const getGardenPresence = (garden: Garden): GardenPresence => {
    const computed = presenceByGardenId[garden.id];
    if (computed) {
      return computed;
    }

    if (garden.source === "both") {
      return "both";
    }
    if (garden.source === "database") {
      return "onlineOnly";
    }
    return "localOnly";
  };

  const getGardenSortTimestamp = (garden: Garden): number => {
    const raw =
      garden.lastEditedDate ?? garden.lastModified ?? garden.createdDate;
    if (!raw) {
      return 0;
    }
    const parsed = new Date(raw).getTime();
    return Number.isFinite(parsed) ? parsed : 0;
  };

  const getPresencePriority = (presence: GardenPresence): number => {
    if (presence === "both") return 0;
    if (presence === "localOnly") return 1;
    return 2;
  };

  const getStatusMeta = (
    presence: GardenPresence,
  ): {
    icon: keyof typeof Ionicons.glyphMap;
    description: string;
  } => {
    if (presence === "localOnly") {
      return {
        icon: "cloud-offline-outline",
        description:
          "Local garden. Sync to share with other users in your tenancy.",
      };
    }
    if (presence === "onlineOnly") {
      return {
        icon: "cloud-outline",
        description:
          "Online garden. This garden has not been opened on this device.",
      };
    }
    return {
      icon: "cloud",
      description: "Synced garden. Previously opened on this device.",
    };
  };

  const getPrivacyMeta = (
    garden: Garden,
  ): {
    icon: keyof typeof Ionicons.glyphMap | null;
    description: string;
  } => {
    const isPrivateGarden =
      garden.visibility === "private" ||
      (garden as any).isPrivate === true ||
      (garden as any).private === true;

    if (isPrivateGarden) {
      return {
        icon: "lock-closed",
        description: "Private garden.",
      };
    }

    return {
      icon: null,
      description: "",
    };
  };

  const sortedOtherGardens = [...otherGardens].sort((first, second) => {
    const firstTime = getGardenSortTimestamp(first);
    const secondTime = getGardenSortTimestamp(second);
    if (firstTime !== secondTime) {
      return secondTime - firstTime;
    }

    const firstPresence = getGardenPresence(first);
    const secondPresence = getGardenPresence(second);
    const firstPriority = getPresencePriority(firstPresence);
    const secondPriority = getPresencePriority(secondPresence);
    if (firstPriority !== secondPriority) {
      return firstPriority - secondPriority;
    }

    return first.name.localeCompare(second.name);
  });

  // Unified list: current-garden header (with inline Add New), active card, then
  // all other gardens sorted by last edited date (desc).
  const allListEntries: GardenListEntry[] = [
    {
      type: "currentGardenHeader",
      key: "current-header",
      garden: activeGarden,
    },
    ...(activeGarden
      ? [
          {
            type: "garden" as const,
            key: `garden-${activeGarden.id}`,
            garden: activeGarden,
          },
        ]
      : []),
    ...sortedOtherGardens.map((garden) => ({
      type: "garden" as const,
      key: `garden-${garden.id}`,
      garden,
    })),
  ];

  /** Renders a single garden row. Used for both the pinned active card and the FlatList items. */
  const renderGardenRow = (garden: Garden, isActive: boolean) => {
    const presence = getGardenPresence(garden);
    const statusMeta = getStatusMeta(presence);
    const privacyMeta = getPrivacyMeta(garden);
    const statusA11yLabel =
      `${statusMeta.description} ${privacyMeta.description}`.trim();
    // TEMP (anonymous release): allow unsigned users to access delete for
    // eligible non-Demo gardens. Keep ownership checks in place.
    const canDeleteGarden = garden.id !== "Demo";
    // &&
    // (user ? presence !== "onlineOnly" : presence === "localOnly");
    const isPrivateGarden =
      garden.visibility === "private" ||
      (garden as any).isPrivate === true ||
      (garden as any).private === true;
    const ownerBadgeText = isPrivateGarden
      ? (garden.createdByName ?? garden.createdBy ?? "Private")
      : "Public";
    const metaBadges = (
      <View style={themedStyles.collectionMetaRow}>
        <Pressable
          accessibilityRole="image"
          accessibilityLabel={statusA11yLabel}
          onHoverIn={
            Platform.OS === "web"
              ? () => setHoveredStatusGardenId(garden.id)
              : undefined
          }
          onHoverOut={
            Platform.OS === "web"
              ? () =>
                  setHoveredStatusGardenId((prev) =>
                    prev === garden.id ? null : prev,
                  )
              : undefined
          }
          style={[
            themedStyles.statusMetaPressable,
            Platform.OS === "web" &&
              hoveredStatusGardenId === garden.id &&
              themedStyles.metaBadgeHovered,
          ]}
        >
          <Ionicons name={statusMeta.icon} size={12} color={colours.idleText} />
          {privacyMeta.icon && (
            <Ionicons
              name={privacyMeta.icon}
              size={12}
              color={colours.idleText}
            />
          )}
          {Platform.OS === "web" && hoveredStatusGardenId === garden.id && (
            <View style={themedStyles.statusTooltip}>
              <Text style={themedStyles.statusTooltipText}>
                {statusA11yLabel}
              </Text>
            </View>
          )}
        </Pressable>

        {getGardenPresence(garden) !== "localOnly" && (
          <Badge
            label={ownerBadgeText}
            icon="person-outline"
            tone="neutral"
            variant="outline"
            size="sm"
            style={themedStyles.metaBadge}
            textStyle={{ color: colours.idleText }}
          />
        )}
        {garden.isProtected && (
          <Badge
            label="Password"
            icon="lock-closed"
            tone="neutral"
            variant="outline"
            size="sm"
            style={themedStyles.metaBadge}
          />
        )}
        {garden.cropCount !== undefined && (
          <Badge
            label={garden.cropCount === 1 ? "1 crop" : `${garden.cropCount} crops`}
            icon="library-outline"
            tone="neutral"
            variant="outline"
            size="sm"
            style={themedStyles.metaBadge}
            textStyle={{ color: colours.idleText }}
          />
        )}
        {getGardenPresence(garden) !== "localOnly" &&
          (garden.lastEditedDate || garden.lastModified) && (
            <Badge
              label={new Date(
                  garden.lastEditedDate ?? garden.lastModified!,
                ).toLocaleDateString(undefined, {
                  year: "numeric",
                  month: "short",
                  day: "numeric",
                })}
              icon="time-outline"
              tone="neutral"
              variant="outline"
              size="sm"
              style={themedStyles.metaBadge}
              textStyle={{ color: colours.idleText }}
            />
          )}
        {loadingGardenId === garden.id && (
          <Badge
            label="Switching..."
            tone="primary"
            variant="subtle"
            size="sm"
            style={themedStyles.metaBadge}
          />
        )}
        {deletingGardenId === garden.id && (
          <Badge
            label="Deleting..."
            tone="warning"
            variant="subtle"
            size="sm"
            style={themedStyles.metaBadge}
          />
        )}
      </View>
    );

    return (
      <View style={themedStyles.gardenItemContainer}>
        <View
          style={[
            themedStyles.collectionItem,
            isActive && themedStyles.selectedCollectionItem,
          ]}
        >
          {/* Left side — non-clickable for active garden (already current) */}
          {isActive ? (
            <View style={themedStyles.collectionItemContent}>
              <View style={themedStyles.collectionItemTextBlock}>
                <Text
                  style={[
                    themedStyles.collectionItemText,
                    themedStyles.selectedCollectionItemText,
                  ]}
                >
                  {garden.name}
                </Text>
                {metaBadges}
              </View>
            </View>
          ) : (
            <TouchableOpacity
              style={themedStyles.collectionItemContent}
              onPress={() => handleSelectGarden(garden)}
              disabled={loadingGardenId !== null || deletingGardenId !== null}
            >
              <View style={themedStyles.collectionItemTextBlock}>
                <Text style={themedStyles.collectionItemText}>
                  {garden.name}
                </Text>
                {metaBadges}
              </View>
            </TouchableOpacity>
          )}

          {/* Right side — action buttons */}
          <View style={themedStyles.actionButtonsContainer}>
            {!isActive && (
              <Button
                label="Switch"
                icon="swap-horizontal-outline"
                variant="neutral"
                size="sm"
                style={themedStyles.switchButton}
                onPress={() => handleSelectGarden(garden)}
                disabled={loadingGardenId !== null || deletingGardenId !== null}
              />
            )}

            {isActive && (
              <Button
                label="Edit details"
                icon={
                  canEditGarden(garden)
                    ? "create-outline"
                    : "lock-closed-outline"
                }
                variant={canEditGarden(garden) ? "secondary" : "neutral"}
                size="sm"
                textStyle={
                  !canEditGarden(garden) && {
                    color: colours.idleText,
                  }
                }
                style={themedStyles.manageButton}
                onPress={() =>
                  canEditGarden(garden)
                    ? handleOpenEditGarden(garden)
                    : showOwnershipAlert(garden.name)
                }
                disabled={loadingGardenId !== null || deletingGardenId !== null}
              />
            )}

            {canDeleteGarden && (
              <IconButton
                icon="trash-outline"
                accessibilityLabel={`Delete ${garden.name}`}
                variant={canEditGarden(garden) ? "destructive" : "neutral"}
                iconColour={
                  canEditGarden(garden) ? colours.warning : colours.idleText
                }
                size="md"
                style={
                  !canEditGarden(garden) && themedStyles.buttonLocked
                }
                onPress={() =>
                  canEditGarden(garden)
                    ? handleDeleteGarden(garden)
                    : showOwnershipAlert(garden.name)
                }
                disabled={loadingGardenId !== null || deletingGardenId !== null}
              />
            )}
          </View>
        </View>
      </View>
    );
  };

  // Use colour scheme
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  return (
    <>
      <Modal
        visible={
          visible &&
          editingGarden === null &&
          newGardenDraft === null &&
          detailsGarden === null
        }
        transparent={true}
        animationType="slide"
        onRequestClose={onClose}
      >
        <View style={themedStyles.modalOverlay}>
          <View style={themedStyles.modalContent}>
            <Text style={themedStyles.modalTitle}>Select a Garden</Text>

            {/* ── Single scrollable list: current header + active + chronological list ── */}
            <FlatList
              data={allListEntries}
              keyExtractor={(entry) => entry.key}
              renderItem={({ item: entry }) => {
                if (entry.type === "currentGardenHeader") {
                  return (
                    <View style={themedStyles.currentGardenHeaderRow}>
                      <Text style={themedStyles.sectionHeader}>
                        Current Garden
                      </Text>
                      <Button
                        label={isCreatingGarden ? undefined : "New Garden"}
                        accessibilityLabel="New Garden"
                        icon="add-circle-outline"
                        variant="secondary"
                        size="sm"
                        loading={isCreatingGarden}
                        style={themedStyles.addNewButtonInline}
                        onPress={handleCreateGarden}
                        disabled={
                          loadingGardenId !== null ||
                          deletingGardenId !== null ||
                          isCreatingGarden
                        }
                      />
                    </View>
                  );
                }
                return renderGardenRow(
                  entry.garden,
                  entry.garden.id === activeGardenId,
                );
              }}
              ListEmptyComponent={
                <Text style={themedStyles.emptyText}>No gardens found</Text>
              }
            />

            <Button
              label="Close"
              variant="neutral"
              size="md"
              fullWidth
              style={themedStyles.closeButton}
              onPress={onClose}
              disabled={loadingGardenId !== null || deletingGardenId !== null}
            />
          </View>
        </View>
      </Modal>
      <GardenDetailsModal
        visible={detailsGarden !== null}
        garden={detailsGarden}
        onClose={() => setDetailsGarden(null)}
      />
      <GardenEditModal
        visible={editingGarden !== null || newGardenDraft !== null}
        mode={newGardenDraft ? "create" : "edit"}
        title={newGardenDraft ? "Create Garden" : "Edit Garden"}
        saveLabel={newGardenDraft ? "Create" : "Save"}
        gardenId={newGardenDraft?.id ?? editingGarden?.id ?? ""}
        gardenName={newGardenDraft?.name ?? editingGarden?.name ?? ""}
        isProtected={editingGarden?.isProtected}
        visibility={newGardenDraft?.visibility ?? editingGarden?.visibility}
        canEdit={editingGarden ? canEditGarden(editingGarden) : true}
        onClose={() => {
          if (newGardenDraft) {
            setNewGardenDraft(null);
            return;
          }
          setEditingGarden(null);
        }}
        onSave={newGardenDraft ? handleCreateGardenSave : undefined}
        onRename={handleRenameGarden}
        onDelete={handleDeleteEditedGarden}
        onVerifyPassword={
          editingGarden
            ? (password) => verifyGardenPassword(editingGarden.id, password)
            : undefined
        }
        onVisibilityChange={
          newGardenDraft
            ? (isPrivate) =>
                setNewGardenDraft((prev) =>
                  prev
                    ? {
                        ...prev,
                        visibility: isPrivate ? "private" : "shared",
                      }
                    : prev,
                )
            : editingGarden
              ? (isPrivate) => setGardenVisibility(editingGarden.id, isPrivate)
              : undefined
        }
      />
    </>
  );
};

// Move styles into a function that takes colours as argument
const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    modalOverlay: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      backgroundColor: "rgba(0, 0, 0, 0.5)",
    },
    actionButtonsContainer: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      marginLeft: 10,
      flexShrink: 0,
    },
    switchButton: {
      flexShrink: 1,
    },
    buttonLocked: {
      opacity: 0.45,
      borderColor: colours.border,
    },
    manageButton: {
      flexShrink: 1,
    },
    modalContent: {
      width: "95%",
      maxWidth: 560,
      maxHeight: "70%",
      backgroundColor: colours.panelBackground,
      borderColor: colours.border,
      borderWidth: 1,
      borderRadius: 8,
      padding: 16,
      ...(Platform.OS !== "web"
        ? {
            shadowRadius: 4,
            elevation: 5,
          }
        : null),
    },
    modalTitle: {
      fontSize: 18,
      fontWeight: "bold",
      marginBottom: 16,
      textAlign: "center",
      color: colours.text,
    },
    modalDescription: {
      textAlign: "center",
      fontSize: 13,
      lineHeight: 18,
      color: colours.idleText,
      marginBottom: 12,
    },
    gardenItemContainer: {
      borderBottomWidth: 1,
      borderColor: colours.border,
      paddingVertical: 4,
    },
    collectionItem: {
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: 12,
      paddingHorizontal: 12,
      borderRadius: 10,
      overflow: "visible",
    },
    selectedCollectionItem: {
      backgroundColor: colours.background,
      borderWidth: 1,
      borderColor: colours.primary,
    },
    collectionItemContent: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      minWidth: 0,
      marginRight: 10,
      overflow: "visible",
    },
    collectionItemTextBlock: {
      flex: 1,
      minWidth: 0,
    },
    collectionItemText: {
      fontSize: 16,
      color: colours.text,
      fontWeight: "500",
    },
    selectedCollectionItemText: {
      fontWeight: "bold",
      color: colours.text,
    },
    collectionMetaRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      marginTop: 4,
      flexWrap: "wrap",
      overflow: "visible",
    },
    metaBadge: {
      flexShrink: 0,
    },
    statusMetaPressable: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 999,
      backgroundColor: colours.panelBackground,
      borderWidth: 1,
      borderColor: colours.border,
      position: "relative",
      overflow: "visible",
      zIndex: 1,
    },
    metaBadgeHovered: {
      zIndex: 999,
    },
    sectionHeader: {
      fontSize: 11,
      fontWeight: "700",
      textTransform: "uppercase",
      letterSpacing: 0.8,
      color: colours.idleText,
      marginTop: 12,
      marginBottom: 4,
      paddingHorizontal: 2,
    },
    currentGardenHeaderRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginTop: 4,
      marginBottom: 4,
    },
    addNewButtonInline: {
      flexShrink: 0,
    },
    statusTooltip: {
      position: "absolute",
      top: -48,
      left: 0,
      width: 260,
      minWidth: 220,
      paddingHorizontal: 8,
      paddingVertical: 6,
      borderRadius: 6,
      borderWidth: 1,
      borderColor: colours.border,
      backgroundColor: colours.panelBackground,
      zIndex: 1000,
      overflow: "visible",
      ...(Platform.OS !== "web"
        ? {
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.12,
            shadowRadius: 4,
            elevation: 4,
          }
        : null),
    },
    statusTooltipText: {
      color: colours.text,
      fontSize: 11,
      lineHeight: 14,
    },
    // Existing styles
    emptyText: {
      textAlign: "center",
      padding: 16,
      color: colours.text,
      fontStyle: "italic",
    },

    closeButton: {
      marginTop: 16,
    },
  });

export default GardenSelectorModal;
