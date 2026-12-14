import React, { useEffect, useState, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  Platform,
} from "react-native";
import {
  fetchLibraryCodes,
  fetchCollectionCodesWithGroups,
  fetchBisacCodes,
  fetchItemTypeCounts,
  fetchItemsCount,
  fetchStatusCounts,
  fetchTransactionLocationCodes,
} from "../api/libraryCollectionStats";
import { fetchGeographicLocations } from "../api/geographicLocations";
import { fetchDeiCategories } from "../api/deiCategories";
import CustomPicker from "./CustomPicker";
import Panel from "./Panel";
import { usePreferences } from "../context/CultivatePreferences";
import { useSettings } from "../context/EndpointSettings";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../context/ThemeContext";
import {
  ALL_STATUSES,
  ITEM_STATUSES,
  describeStatuses,
  normalizeStatuses,
} from "../constants/itemStatuses";
import { lightColours, darkColours } from "../styles/colours";
import { IconButton } from "./Button";
import {
  getAllLibraryGroups,
  groupNameToValue,
  getLibrariesInGroup,
} from "../utils/libraryGroupings";

// Virtual GROUP_ collection codes encode a server-side collection_groupings group name
const decodeGroupValue = (code: string): string =>
  code.replace("GROUP_", "").replace(/_/g, " ");

const DEFAULT_BISAC_CODE: string[] = ["ALL_BISAC"];
const DEFAULT_GEO_CODE: string[] = ["ALL_GEO"];
const DEFAULT_DEI_CODE: string[] = ["ALL_DEI"];
const DEFAULT_ITEM_TYPE_CODE: string[] = ["ALL_ITEM_TYPES"];

// Splits a collection selection into explicit collection codes vs. decoded group names
const partitionCollectionSelection = (
  collectionValue: string | string[] | undefined,
): { collections: string[]; groups: string[] } => {
  const values = Array.isArray(collectionValue)
    ? collectionValue
    : collectionValue
      ? [collectionValue]
      : [];
  const valid = values.filter((c) => c !== "ALL" && c !== "");

  const collections: string[] = [];
  const groups: string[] = [];
  valid.forEach((code) => {
    if (code.startsWith("GROUP_")) {
      groups.push(decodeGroupValue(code));
    } else {
      collections.push(code);
    }
  });

  return { collections, groups };
};

// Add interface for the new count structure
interface ItemsCount {
  total: number;
  onLoan: number;
  available: number;
}

interface LibraryCollectionPanelProps {
  libraryCode: string | string[]; // Updated to support arrays
  collectionCode: string | string[]; // Updated to support arrays
  onLibraryChange: (code: string | string[]) => void; // Updated to support arrays
  onCollectionChange: (code: string | string[]) => void; // Updated to support arrays
  expanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
  isEditMode?: boolean;
  // NEW: Add bypass-specific callback
  onBypassChange?: (
    isBypassed: boolean,
    libraryCode: string | string[],
    collectionCode: string | string[],
  ) => void;
  // NEW: Add filter parameters for summary
  author?: string;
  title?: string;
  // BISAC filter
  bisacCode?: string | string[];
  onBisacChange?: (code: string | string[]) => void;
  // Geography filter
  geoCode?: string | string[];
  onGeoChange?: (code: string | string[]) => void;
  // DEI filter
  deiCode?: string | string[];
  onDeiChange?: (code: string | string[]) => void;
  // Item type filter
  itemTypeCode?: string | string[];
  onItemTypeChange?: (code: string | string[]) => void;
  notAvailableAt?: string[];
  onNotAvailableAtChange?: (codes: string[]) => void;
  neverBorrowedAt?: string[];
  onNeverBorrowedAtChange?: (codes: string[]) => void;
  isLibraryCollectionBypassed?: boolean;
  /** Item statuses to include; empty means all. The picker shows only when onStatusChange is set. */
  statusCodes?: string[];
  onStatusChange?: (codes: string[]) => void;
  /** Panel title. Defaults to "Library & Collection". */
  panelTitle?: string;
}

const NO_STATUSES: string[] = [];
const NO_LOCATIONS: string[] = [];

const LibraryCollectionSelector = ({
  libraryCode,
  collectionCode,
  onLibraryChange,
  onCollectionChange,
  expanded: externalExpanded,
  onExpandedChange,
  isEditMode = false,
  // NEW: Add bypass change handler
  onBypassChange,
  // NEW: Add filter parameters
  author,
  title,
  // BISAC
  bisacCode = DEFAULT_BISAC_CODE,
  onBisacChange,
  // Geography
  geoCode = DEFAULT_GEO_CODE,
  onGeoChange,
  // DEI
  deiCode = DEFAULT_DEI_CODE,
  onDeiChange,
  // Item type
  itemTypeCode = DEFAULT_ITEM_TYPE_CODE,
  onItemTypeChange,
  notAvailableAt = NO_LOCATIONS,
  onNotAvailableAtChange,
  neverBorrowedAt = NO_LOCATIONS,
  onNeverBorrowedAtChange,
  isLibraryCollectionBypassed = false,
  statusCodes = NO_STATUSES,
  onStatusChange,
  panelTitle = "Library & Collection",
}: LibraryCollectionPanelProps) => {
  const {
    colours,
    showBisacFilter,
    showGeographicFilter,
    showDeiFilter,
    showItemTypeFilter,
    showExcludedLibrariesFilter,
  } = useTheme();
  const themedStyles = styles(colours);

  // Get preferences context
  const { getAnalyzeDefaults } = usePreferences();

  // Get settings context for serverless URL
  const { serverlessUrl } = useSettings();

  // Remove local state for default codes - use context instead
  const [libraryCodes, setLibraryCodes] = useState<
    { label: string; value: string }[]
  >([{ label: "Select a library...", value: "" }]);
  const [libraryCodesLoading, setLibraryCodesLoading] = useState(true);

  const notAvailableLibraryOptions = useMemo(
    () => [
      { label: "None", value: "NONE", exclusive: true },
      ...libraryCodes.filter(
        (code) =>
          code.value !== "ALL_LIBRARIES" &&
          code.value !== "NONE" &&
          code.value !== "" &&
          !code.value.startsWith("GROUP_"),
      ),
    ],
    [libraryCodes],
  );
  const [transactionLocationOptions, setTransactionLocationOptions] = useState<
    { label: string; value: string }[]
  >([]);
  const neverBorrowedLocationOptions = useMemo(
    () => [
      { label: "None", value: "NONE", exclusive: true },
      ...transactionLocationOptions.filter((option) => option.value !== "NONE"),
    ],
    [transactionLocationOptions],
  );
  const [transactionLocationCodesLoading, setTransactionLocationCodesLoading] =
    useState(false);
  const [transactionLocationCodesError, setTransactionLocationCodesError] =
    useState<string | null>(null);
  const [collectionCodes, setCollectionCodes] = useState<
    { label: string; value: string }[]
  >([{ label: "All Collections", value: "ALL" }]);
  const [collectionCodesLoading, setCollectionCodesLoading] = useState(false);

  // BISAC state
  const [bisacOptions, setBisacOptions] = useState<
    { label: string; value: string }[]
  >([{ label: "All BISAC", value: "ALL_BISAC" }]);
  const [bisacLoading, setBisacLoading] = useState(false);

  // Geography state
  const [geoOptions, setGeoOptions] = useState<
    { label: string; value: string }[]
  >([{ label: "All Locations", value: "ALL_GEO" }]);
  const [geoLoading, setGeoLoading] = useState(false);

  // DEI state
  const [deiOptions, setDeiOptions] = useState<
    { label: string; value: string }[]
  >([{ label: "All DEI Categories", value: "ALL_DEI" }]);
  const [deiLoading, setDeiLoading] = useState(false);
  const [selectedDei, setSelectedDei] = useState<string | string[]>(deiCode);

  // Item type state
  const [itemTypeOptions, setItemTypeOptions] = useState<
    { label: string; value: string }[]
  >([{ label: "All Item Types", value: "ALL_ITEM_TYPES" }]);
  const [itemTypeLoading, setItemTypeLoading] = useState(false);
  const [selectedItemType, setSelectedItemType] = useState<string | string[]>(
    itemTypeCode,
  );

  // Update itemCount to use the new interface
  const [itemCount, setItemCount] = useState<ItemsCount | null>(null);
  const [countLoading, setCountLoading] = useState(false);
  const [statusCounts, setStatusCounts] = useState<Record<
    string,
    number
  > | null>(null);
  const statusOptions = useMemo(
    () => [
      { label: "All Statuses", value: ALL_STATUSES, exclusive: true },
      ...ITEM_STATUSES.map(({ label, value }) => {
        const count = statusCounts?.[value];
        return count === undefined
          ? { label, value }
          : { label: `${label} (${count})`, value, count };
      }),
    ],
    [statusCounts],
  );

  const [internalIsExpanded, setInternalIsExpanded] = useState(false);
  const isExpanded = externalExpanded ?? internalIsExpanded;

  const handleExpandedChange = (expanded: boolean) => {
    onExpandedChange?.(expanded);
    if (externalExpanded === undefined) {
      setInternalIsExpanded(expanded);
    }
  };
  const [hasLoadedFromStorage, setHasLoadedFromStorage] = useState(false);

  // NEW: Add bypass state
  const [isBypassed, setIsBypassed] = useState(false);

  const normalizeSelection = (value: string | string[]): string[] => {
    const values = Array.isArray(value) ? value : [value];
    return values
      .map((entry) => (entry ?? "").trim())
      .filter((entry) => entry.length > 0);
  };

  const areSelectionValuesEqual = (
    left: string | string[],
    right: string | string[],
  ): boolean => {
    const normalizedLeft = [...normalizeSelection(left)].sort();
    const normalizedRight = [...normalizeSelection(right)].sort();
    if (normalizedLeft.length !== normalizedRight.length) {
      return false;
    }
    return normalizedLeft.every(
      (value, index) => value === normalizedRight[index],
    );
  };

  // Load stored selections when component mounts - ONLY ONCE
  useEffect(() => {
    const loadStoredSelections = () => {
      if (!isEditMode && !libraryCode && !hasLoadedFromStorage) {
        const analyzeDefaults = getAnalyzeDefaults();

        // Safety check to ensure analyzeDefaults exists
        if (
          analyzeDefaults &&
          analyzeDefaults.libraryCode &&
          !areSelectionValuesEqual(analyzeDefaults.libraryCode, libraryCode)
        ) {
          onLibraryChange(analyzeDefaults.libraryCode);
        }

        if (
          analyzeDefaults &&
          analyzeDefaults.collectionCode &&
          !areSelectionValuesEqual(
            analyzeDefaults.collectionCode,
            collectionCode,
          )
        ) {
          onCollectionChange(analyzeDefaults.collectionCode);
        }

        setHasLoadedFromStorage(true);
      }
    };

    loadStoredSelections();
  }, []); // Remove all dependencies to only run once

  // Load library codes on mount - NOW USES CONTEXT
  useEffect(() => {
    const loadLibraryCodes = async () => {
      try {
        setLibraryCodesLoading(true);
        // Pass serverlessUrl from context to API function
        const codes = await fetchLibraryCodes(serverlessUrl, true);

        const groupOptions = getAllLibraryGroups().map((groupName) => ({
          label: groupName,
          value: groupNameToValue(groupName),
        }));

        const formattedCodes = [
          //{ label: "Select a library...", value: "" },
          { label: "All Libraries", value: "ALL_LIBRARIES" },
          ...groupOptions,
          ...codes.map((code) => ({
            label: code.label,
            value: code.value,
            count: code.count,
          })),
        ];

        setLibraryCodes(formattedCodes);

        // Only set initial library code if we haven't loaded from storage and no current selection
        if (!libraryCode && !isEditMode && !hasLoadedFromStorage) {
          const analyzeDefaults = getAnalyzeDefaults();
          // Safety check and fallback to first code if no stored default
          const initialLibrary =
            (analyzeDefaults && analyzeDefaults.libraryCode) ||
            codes[0]?.value ||
            "";
          if (
            initialLibrary &&
            !areSelectionValuesEqual(initialLibrary, libraryCode)
          ) {
            onLibraryChange(initialLibrary);
          }
        }
      } catch (error) {
        console.error("Error fetching library codes:", error);
      } finally {
        setLibraryCodesLoading(false);
      }
    };

    // Only load if serverlessUrl is available
    if (serverlessUrl) {
      loadLibraryCodes();
    }
  }, [serverlessUrl]); // Depend on serverlessUrl instead of empty array

  useEffect(() => {
    if (!serverlessUrl || !showExcludedLibrariesFilter) return;

    let isCurrent = true;
    const loadTransactionLocationCodes = async () => {
      try {
        setTransactionLocationCodesLoading(true);
        setTransactionLocationCodesError(null);
        const codes = await fetchTransactionLocationCodes(serverlessUrl);
        if (isCurrent) {
          setTransactionLocationOptions(codes);
        }
      } catch (error) {
        console.error("Error fetching transaction location codes:", error);
        if (isCurrent) {
          setTransactionLocationCodesError(
            error instanceof Error ? error.message : String(error),
          );
        }
      } finally {
        if (isCurrent) {
          setTransactionLocationCodesLoading(false);
        }
      }
    };

    void loadTransactionLocationCodes();
    return () => {
      isCurrent = false;
    };
  }, [serverlessUrl, showExcludedLibrariesFilter]);

  // Load collections when library changes - NOW USES CONTEXT
  useEffect(() => {
    const loadCollectionCodes = async () => {
      if (!libraryCode || !serverlessUrl) {
        setCollectionCodes([{ label: "All Collections", value: "ALL" }]);
        return;
      }

      try {
        setCollectionCodesLoading(true);

        const validLibraryCodes = Array.isArray(libraryCode)
          ? libraryCode.filter(
              (code) =>
                code !== "ALL_LIBRARIES" &&
                code !== "" &&
                !code.startsWith("GROUP_"),
            )
          : libraryCode === "ALL_LIBRARIES" ||
              (typeof libraryCode === "string" &&
                libraryCode.startsWith("GROUP_"))
            ? []
            : libraryCode
              ? [libraryCode]
              : [];

        const libraryCodeForFetch =
          validLibraryCodes.length > 0 ? validLibraryCodes : undefined;

        // Pass serverlessUrl from context to API function
        const { collections: codes, groups } =
          await fetchCollectionCodesWithGroups(
            serverlessUrl,
            libraryCodeForFetch,
            true,
          );

        // Group counts are already aggregated server-side, so no local expansion is needed
        const groupOptions = groups.map((group) => ({
          label: `${group.value} (${group.count ?? 0})`,
          value: `GROUP_${group.value.replace(/\s+/g, "_")}`,
          count: group.count,
        }));

        const formattedCodes = [
          { label: "All Collections", value: "ALL" },
          ...groupOptions,
          {
            label: "--- Individual Collections ---",
            value: "SEPARATOR",
            disabled: true,
          },
          ...codes.map((code) => ({
            label: code.label,
            value: code.value,
            count: code.count,
          })),
        ];

        setCollectionCodes(formattedCodes);

        // Only set default collection if no current selection and not in edit mode
        if (!collectionCode && !isEditMode) {
          const analyzeDefaults = getAnalyzeDefaults();
          // Safety check and fallback to "ALL"
          const initialCollection =
            (analyzeDefaults && analyzeDefaults.collectionCode) || "ALL";
          if (
            initialCollection &&
            !areSelectionValuesEqual(initialCollection, collectionCode)
          ) {
            onCollectionChange(initialCollection);
          }
        }
      } catch (error) {
        console.error("Error fetching collection codes:", error);
      } finally {
        setCollectionCodesLoading(false);
      }
    };

    loadCollectionCodes();
  }, [libraryCode, serverlessUrl]); // Add serverlessUrl to dependencies

  // Load BISAC codes when library or collection changes
  useEffect(() => {
    if (!showBisacFilter) return;

    const loadBisacCodes = async () => {
      if (!serverlessUrl) return;
      try {
        setBisacLoading(true);

        const validLibraryCodesForBisac = Array.isArray(libraryCode)
          ? libraryCode.filter(
              (code) =>
                code !== "ALL_LIBRARIES" &&
                code !== "" &&
                !code.startsWith("GROUP_"),
            )
          : libraryCode === "ALL_LIBRARIES" ||
              (typeof libraryCode === "string" &&
                libraryCode.startsWith("GROUP_"))
            ? []
            : libraryCode
              ? [libraryCode]
              : [];

        let collectionForBisac: string[] | undefined;
        let collectionGroupForBisac: string[] | undefined;
        {
          const { collections, groups } =
            partitionCollectionSelection(collectionCode);
          collectionForBisac = collections.length > 0 ? collections : undefined;
          collectionGroupForBisac = groups.length > 0 ? groups : undefined;
        }

        let itemTypeForBisac: string[] | undefined;
        if (Array.isArray(selectedItemType)) {
          const valid = selectedItemType.filter(
            (c) => c !== "ALL_ITEM_TYPES" && c !== "",
          );
          itemTypeForBisac = valid.length > 0 ? valid : undefined;
        } else {
          itemTypeForBisac =
            selectedItemType === "ALL_ITEM_TYPES"
              ? undefined
              : [selectedItemType];
        }

        const codes = await fetchBisacCodes(
          serverlessUrl,
          validLibraryCodesForBisac.length > 0
            ? validLibraryCodesForBisac
            : undefined,
          collectionForBisac,
          true,
          itemTypeForBisac,
          collectionGroupForBisac,
        );

        setBisacOptions([
          { label: "All BISAC", value: "ALL_BISAC" },
          ...codes.map((c) => ({
            label: c.label,
            value: c.value,
            count: c.count,
          })),
        ]);
      } catch (error) {
        console.error("Error fetching BISAC codes:", error);
      } finally {
        setBisacLoading(false);
      }
    };

    loadBisacCodes();
  }, [
    libraryCode,
    collectionCode,
    selectedItemType,
    serverlessUrl,
    showBisacFilter,
  ]);

  // Reset bisacCode to default when BISAC filter is disabled
  useEffect(() => {
    if (
      !showBisacFilter &&
      !areSelectionValuesEqual(bisacCode, DEFAULT_BISAC_CODE)
    ) {
      onBisacChange?.([...DEFAULT_BISAC_CODE]);
    }
  }, [showBisacFilter, bisacCode]);

  // Load geographic locations when library or collection changes
  useEffect(() => {
    if (!showGeographicFilter) return;

    const loadGeoLocations = async () => {
      if (!serverlessUrl) return;
      try {
        setGeoLoading(true);

        const validLibraryCodesForGeo = Array.isArray(libraryCode)
          ? libraryCode.filter(
              (code) =>
                code !== "ALL_LIBRARIES" &&
                code !== "" &&
                !code.startsWith("GROUP_"),
            )
          : libraryCode === "ALL_LIBRARIES" ||
              (typeof libraryCode === "string" &&
                libraryCode.startsWith("GROUP_"))
            ? []
            : libraryCode
              ? [libraryCode]
              : [];

        const libraryForGeo =
          validLibraryCodesForGeo.length > 0
            ? validLibraryCodesForGeo
            : undefined;

        let collectionForGeo: string[] | undefined;
        let collectionGroupForGeo: string[] | undefined;
        {
          const { collections, groups } =
            partitionCollectionSelection(collectionCode);
          collectionForGeo = collections.length > 0 ? collections : undefined;
          collectionGroupForGeo = groups.length > 0 ? groups : undefined;
        }

        let itemTypeForGeo: string[] | undefined;
        if (Array.isArray(selectedItemType)) {
          const valid = selectedItemType.filter(
            (c) => c !== "ALL_ITEM_TYPES" && c !== "",
          );
          itemTypeForGeo = valid.length > 0 ? valid : undefined;
        } else {
          itemTypeForGeo =
            selectedItemType === "ALL_ITEM_TYPES"
              ? undefined
              : [selectedItemType];
        }

        const locations = await fetchGeographicLocations(
          serverlessUrl,
          libraryForGeo,
          collectionForGeo,
          true,
          itemTypeForGeo,
          collectionGroupForGeo,
        );

        setGeoOptions([
          { label: "All Locations", value: "ALL_GEO" },
          ...locations.map((loc) => ({
            label: loc.label,
            value: loc.value,
            count: loc.count,
          })),
        ]);
      } catch (error) {
        console.error("Error fetching geographic locations:", error);
      } finally {
        setGeoLoading(false);
      }
    };

    loadGeoLocations();
  }, [
    libraryCode,
    collectionCode,
    selectedItemType,
    serverlessUrl,
    showGeographicFilter,
  ]);

  // Reset geoCode to default when geographic filter is disabled
  useEffect(() => {
    if (
      !showGeographicFilter &&
      !areSelectionValuesEqual(geoCode, DEFAULT_GEO_CODE)
    ) {
      onGeoChange?.([...DEFAULT_GEO_CODE]);
    }
  }, [showGeographicFilter, geoCode]);

  // Load DEI categories when DEI filter is enabled or library/collection changes
  useEffect(() => {
    if (!showDeiFilter || !serverlessUrl) return;

    const loadDeiCategories = async () => {
      try {
        setDeiLoading(true);

        const validLibraryCodesForDei = Array.isArray(libraryCode)
          ? libraryCode.filter(
              (code) =>
                code !== "ALL_LIBRARIES" &&
                code !== "" &&
                !code.startsWith("GROUP_"),
            )
          : libraryCode === "ALL_LIBRARIES" ||
              (typeof libraryCode === "string" &&
                libraryCode.startsWith("GROUP_"))
            ? []
            : libraryCode
              ? [libraryCode]
              : [];

        const libraryForDei =
          validLibraryCodesForDei.length > 0
            ? validLibraryCodesForDei
            : undefined;

        let collectionForDei: string[] | undefined;
        let collectionGroupForDei: string[] | undefined;
        {
          const { collections, groups } =
            partitionCollectionSelection(collectionCode);
          collectionForDei = collections.length > 0 ? collections : undefined;
          collectionGroupForDei = groups.length > 0 ? groups : undefined;
        }

        let itemTypeForDei: string[] | undefined;
        if (Array.isArray(selectedItemType)) {
          const valid = selectedItemType.filter(
            (c) => c !== "ALL_ITEM_TYPES" && c !== "",
          );
          itemTypeForDei = valid.length > 0 ? valid : undefined;
        } else {
          itemTypeForDei =
            selectedItemType === "ALL_ITEM_TYPES"
              ? undefined
              : [selectedItemType];
        }

        const categories = await fetchDeiCategories(
          serverlessUrl,
          libraryForDei,
          collectionForDei,
          true,
          itemTypeForDei,
          collectionGroupForDei,
        );

        setDeiOptions([
          { label: "All DEI Categories", value: "ALL_DEI" },
          ...categories.map((category) => ({
            label: category.label,
            value: category.value,
            count: category.count,
          })),
        ]);
      } catch (error) {
        console.error("Error fetching DEI categories:", error);
      } finally {
        setDeiLoading(false);
      }
    };

    loadDeiCategories();
  }, [
    libraryCode,
    collectionCode,
    selectedItemType,
    serverlessUrl,
    showDeiFilter,
  ]);

  // Sync local picker state when the controlled deiCode prop changes
  // Guard prevents a re-render loop when deiCode is an unstable default prop reference
  useEffect(() => {
    if (!areSelectionValuesEqual(selectedDei, deiCode)) {
      setSelectedDei(deiCode);
    }
  }, [deiCode]);

  // Reset DEI selection to default when DEI filter is disabled
  useEffect(() => {
    if (
      !showDeiFilter &&
      !areSelectionValuesEqual(selectedDei, DEFAULT_DEI_CODE)
    ) {
      if (onDeiChange) {
        onDeiChange([...DEFAULT_DEI_CODE]);
      } else {
        setSelectedDei([...DEFAULT_DEI_CODE]);
      }
    }
  }, [showDeiFilter, selectedDei]);

  // Load item types when item type filter is enabled or library/collection changes
  useEffect(() => {
    if (!showItemTypeFilter || !serverlessUrl) return;
    const controller = new AbortController();

    const loadItemTypes = async () => {
      try {
        setItemTypeLoading(true);

        // Count item types under every other filter selection so the
        // numbers line up with the panel's total items.
        const types = await fetchItemTypeCounts(
          serverlessUrl,
          buildSelectionCountParams(),
          controller.signal,
        );
        if (controller.signal.aborted) return;

        setItemTypeOptions([
          { label: "All Item Types", value: "ALL_ITEM_TYPES" },
          ...types.map((type) => ({
            label: type.label,
            value: type.value,
            count: type.count,
          })),
        ]);
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error("Error fetching item types:", error);
      } finally {
        if (!controller.signal.aborted) setItemTypeLoading(false);
      }
    };

    loadItemTypes();
    return () => controller.abort();
  }, [
    libraryCode,
    collectionCode,
    bisacCode,
    geoCode,
    selectedDei,
    notAvailableAt,
    neverBorrowedAt,
    statusCodes,
    isLibraryCollectionBypassed,
    serverlessUrl,
    showItemTypeFilter,
  ]);

  // Sync local picker state when the controlled itemTypeCode prop changes
  useEffect(() => {
    if (!areSelectionValuesEqual(selectedItemType, itemTypeCode)) {
      setSelectedItemType(itemTypeCode);
    }
  }, [itemTypeCode]);

  // Reset item type selection to default when item type filter is disabled
  useEffect(() => {
    if (
      !showItemTypeFilter &&
      !areSelectionValuesEqual(selectedItemType, DEFAULT_ITEM_TYPE_CODE)
    ) {
      if (onItemTypeChange) {
        onItemTypeChange([...DEFAULT_ITEM_TYPE_CODE]);
      } else {
        setSelectedItemType([...DEFAULT_ITEM_TYPE_CODE]);
      }
    }
  }, [showItemTypeFilter, selectedItemType]);

  // NEW: Clear function - resets to "All Libraries" and "All Collections"
  const handleClear = () => {
    if (!areSelectionValuesEqual(libraryCode, ["ALL_LIBRARIES"])) {
      onLibraryChange(["ALL_LIBRARIES"]);
    }
    if (!areSelectionValuesEqual(collectionCode, ["ALL"])) {
      onCollectionChange(["ALL"]);
    }
    if (!areSelectionValuesEqual(bisacCode, DEFAULT_BISAC_CODE)) {
      onBisacChange?.([...DEFAULT_BISAC_CODE]);
    }
    if (!areSelectionValuesEqual(geoCode, DEFAULT_GEO_CODE)) {
      onGeoChange?.([...DEFAULT_GEO_CODE]);
    }
    if (!areSelectionValuesEqual(selectedDei, DEFAULT_DEI_CODE)) {
      if (onDeiChange) {
        onDeiChange([...DEFAULT_DEI_CODE]);
      } else {
        setSelectedDei([...DEFAULT_DEI_CODE]);
      }
    }
    if (!areSelectionValuesEqual(selectedItemType, DEFAULT_ITEM_TYPE_CODE)) {
      if (onItemTypeChange) {
        onItemTypeChange([...DEFAULT_ITEM_TYPE_CODE]);
      } else {
        setSelectedItemType([...DEFAULT_ITEM_TYPE_CODE]);
      }
    }
    onNotAvailableAtChange?.([]);
    onNeverBorrowedAtChange?.([]);
    onStatusChange?.([]);
    setIsBypassed(false); // Reset bypass when clearing
  };

  // NEW: Bypass function - immediately triggers chart refresh
  const handleBypass = () => {
    if (isBypassed) {
      // Un-bypass: restore the current selections and trigger chart refresh
      setIsBypassed(false);
      if (onBypassChange) {
        onBypassChange(false, libraryCode, collectionCode);
      }
    } else {
      // Bypass: apply empty filters but keep form values, trigger chart refresh
      setIsBypassed(true);
      if (onBypassChange) {
        onBypassChange(true, [], ["ALL"]);
      }
    }
  };

  // NEW: Check if we have non-default selections - updated to handle arrays
  const hasFilterSelections = () => {
    const hasLibrarySelections = Array.isArray(libraryCode)
      ? libraryCode.length > 0 && !libraryCode.includes("ALL_LIBRARIES")
      : libraryCode !== "" && libraryCode !== "ALL_LIBRARIES";

    const hasCollectionSelections = Array.isArray(collectionCode)
      ? collectionCode.length > 0 && !collectionCode.includes("ALL")
      : collectionCode !== "" && collectionCode !== "ALL";

    const hasBisacSelections = Array.isArray(bisacCode)
      ? bisacCode.length > 0 && !bisacCode.includes("ALL_BISAC")
      : bisacCode !== "" && bisacCode !== "ALL_BISAC";

    const hasGeoSelections = Array.isArray(geoCode)
      ? geoCode.length > 0 && !geoCode.includes("ALL_GEO")
      : geoCode !== "" && geoCode !== "ALL_GEO";

    const hasDeiSelections = Array.isArray(selectedDei)
      ? selectedDei.length > 0 && !selectedDei.includes("ALL_DEI")
      : selectedDei !== "" && selectedDei !== "ALL_DEI";

    const hasItemTypeSelections = Array.isArray(selectedItemType)
      ? selectedItemType.length > 0 &&
        !selectedItemType.includes("ALL_ITEM_TYPES")
      : selectedItemType !== "" && selectedItemType !== "ALL_ITEM_TYPES";

    return (
      hasLibrarySelections ||
      hasCollectionSelections ||
      hasBisacSelections ||
      hasGeoSelections ||
      hasDeiSelections ||
      hasItemTypeSelections
    );
  };

  const hasSelections = () =>
    hasFilterSelections() ||
    notAvailableAt.length > 0 ||
    neverBorrowedAt.length > 0 ||
    statusCodes.length > 0;

  // Shared filter params for the panel total and the item type counts
  const buildSelectionCountParams = (): any => {
    const params: any = {};

    // Handle library codes - support both single and multiple
    if (Array.isArray(libraryCode)) {
      const validLibraryCodes = libraryCode
        .filter((code) => code !== "ALL_LIBRARIES" && code !== "")
        .flatMap((code) =>
          code.startsWith("GROUP_")
            ? getLibrariesInGroup(
                code.replace("GROUP_", "").replace(/_/g, " "),
              )
            : [code],
        );
      if (validLibraryCodes.length > 0) {
        params.libraryCodes = validLibraryCodes;
      }
    } else if (libraryCode !== "ALL_LIBRARIES") {
      params.libraryCode = libraryCode;
    }

    // UPDATED: Handle collection codes - split into explicit codes vs fixed groups
    {
      const { collections, groups } =
        partitionCollectionSelection(collectionCode);
      if (collections.length > 0) {
        params.collectionCodes = collections;
      }
      if (groups.length > 0) {
        params.collectionGroups = groups;
      }
    }

    // Add BISAC filter - support both single and multiple codes
    if (Array.isArray(bisacCode)) {
      const validBisac = bisacCode.filter(
        (c) => c !== "ALL_BISAC" && c !== "",
      );
      if (validBisac.length > 0) {
        params.bisacCodes = validBisac;
      }
    } else if (bisacCode && bisacCode !== "ALL_BISAC") {
      params.bisacCodes = [bisacCode];
    }

    // Add geography filter - support both single and multiple codes
    if (Array.isArray(geoCode)) {
      const validGeo = geoCode.filter((c) => c !== "ALL_GEO" && c !== "");
      if (validGeo.length > 0) {
        params.geographyCodes = validGeo;
      }
    } else if (geoCode && geoCode !== "ALL_GEO") {
      params.geographyCodes = [geoCode];
    }

    // Add DEI filter
    if (Array.isArray(selectedDei)) {
      const validDei = selectedDei.filter(
        (c) => c !== "ALL_DEI" && c !== "",
      );
      if (validDei.length > 0) {
        params.deiCodes = validDei;
      }
    } else if (selectedDei && selectedDei !== "ALL_DEI") {
      params.deiCodes = [selectedDei];
    }

    // Add item type filter
    if (Array.isArray(selectedItemType)) {
      const validItemTypes = selectedItemType.filter(
        (c) => c !== "ALL_ITEM_TYPES" && c !== "",
      );
      if (validItemTypes.length > 0) {
        params.itemTypeCodes = validItemTypes;
      }
    } else if (selectedItemType && selectedItemType !== "ALL_ITEM_TYPES") {
      params.itemTypeCodes = [selectedItemType];
    }

    if (!isLibraryCollectionBypassed) {
      const excludedAvailabilityLocations = [...new Set(
        notAvailableAt
          .flatMap((value) => String(value ?? "").split(","))
          .map((value) => value.trim())
          .filter((value) => value && value !== "NONE"),
      )];
      const excludedPreviousLocations = [...new Set(
        neverBorrowedAt
          .flatMap((value) => String(value ?? "").split(","))
          .map((value) => value.trim())
          .filter((value) => value && value !== "NONE"),
      )];

      if (excludedAvailabilityLocations.length > 0) {
        params.excludedLibraries = excludedAvailabilityLocations;
      }
      if (excludedPreviousLocations.length > 0) {
        params.excludedPreviousLibraries = excludedPreviousLocations;
      }
      if (statusCodes.length > 0) {
        params.statusType = statusCodes;
      }
    }

    return params;
  };

  // Fetch item counts when selection changes - NOW USES CONTEXT
  useEffect(() => {
    if (
      !libraryCode ||
      (Array.isArray(libraryCode) && libraryCode.length === 0) ||
      !serverlessUrl
    ) {
      setItemCount(null);
      return;
    }

    // Ignore a slower, older request that finishes after a newer one
    let isCurrent = true;
    const fetchCount = async () => {
      try {
        setCountLoading(true);
        const params = buildSelectionCountParams();

        // Pass serverlessUrl from context to API function
        const countResponse = await fetchItemsCount(serverlessUrl, params);
        if (isCurrent) setItemCount(countResponse);
      } catch (error) {
        if (!isCurrent) return;
        console.error("Error fetching item count:", error);
        setItemCount(null);
      } finally {
        if (isCurrent) setCountLoading(false);
      }
    };

    fetchCount();
    return () => {
      isCurrent = false;
    };
  }, [
    libraryCode,
    collectionCode,
    bisacCode,
    geoCode,
    selectedDei,
    selectedItemType,
    notAvailableAt,
    neverBorrowedAt,
    statusCodes,
    isLibraryCollectionBypassed,
    serverlessUrl,
  ]);

  // Count each status under every other filter selection, for the Status picker
  const showStatusFilter = Boolean(onStatusChange);
  useEffect(() => {
    if (!showStatusFilter || !serverlessUrl) return;
    const controller = new AbortController();

    fetchStatusCounts(
      serverlessUrl,
      buildSelectionCountParams(),
      controller.signal,
    )
      .then((counts) => {
        if (!controller.signal.aborted) setStatusCounts(counts);
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        console.error("Error fetching status counts:", error);
        setStatusCounts(null);
      });

    return () => controller.abort();
  }, [
    libraryCode,
    collectionCode,
    bisacCode,
    geoCode,
    selectedDei,
    selectedItemType,
    notAvailableAt,
    neverBorrowedAt,
    isLibraryCollectionBypassed,
    serverlessUrl,
    showStatusFilter,
  ]);

  // NEW: Helper function to get filter summary - updated to handle arrays
  const getFilterSummary = () => {
    const filters = [];

    // Add library info - handle arrays
    if (Array.isArray(libraryCode)) {
      if (libraryCode.length === 1 && libraryCode[0] === "ALL_LIBRARIES") {
        filters.push("All Libraries");
      } else if (libraryCode.length > 0) {
        const validCodes = libraryCode.filter(
          (code) => code !== "ALL_LIBRARIES" && code !== "",
        );
        if (validCodes.length === 1) {
          filters.push(validCodes[0]);
        } else if (validCodes.length > 1) {
          filters.push(`${validCodes.length} libraries`);
        }
      }
    } else if (libraryCode && libraryCode !== "ALL_LIBRARIES") {
      filters.push(libraryCode);
    } else if (libraryCode === "ALL_LIBRARIES") {
      filters.push("All Libraries");
    }

    // Add collection info - handle arrays
    if (Array.isArray(collectionCode)) {
      if (collectionCode.length === 1 && collectionCode[0] === "ALL") {
        filters.push("All Collections");
      } else if (collectionCode.length > 0) {
        const validCodes = collectionCode.filter(
          (code) => code !== "ALL" && code !== "",
        );
        if (validCodes.length === 1) {
          const code = validCodes[0];
          if (code.startsWith("GROUP_")) {
            filters.push(decodeGroupValue(code));
          } else {
            filters.push(code);
          }
        } else if (validCodes.length > 1) {
          filters.push(`${validCodes.length} collections`);
        }
      }
    } else if (collectionCode && collectionCode !== "ALL") {
      if (collectionCode.startsWith("GROUP_")) {
        filters.push(decodeGroupValue(collectionCode));
      } else {
        filters.push(collectionCode);
      }
    }

    // Add author/title filters
    if (author && author.trim()) {
      filters.push(`Author: ${author}`);
    }
    if (title && title.trim()) {
      filters.push(`Title: ${title}`);
    }

    // Add BISAC filter
    if (Array.isArray(bisacCode)) {
      const validCodes = bisacCode.filter((c) => c !== "ALL_BISAC" && c !== "");
      if (validCodes.length === 1) {
        filters.push(`BISAC: ${validCodes[0]}`);
      } else if (validCodes.length > 1) {
        filters.push(`${validCodes.length} BISAC`);
      }
    } else if (bisacCode && bisacCode !== "ALL_BISAC") {
      filters.push(`BISAC: ${bisacCode}`);
    }

    // Add Geography filter
    if (Array.isArray(geoCode)) {
      const validCodes = geoCode.filter((c) => c !== "ALL_GEO" && c !== "");
      if (validCodes.length === 1) {
        filters.push(`Geo: ${validCodes[0]}`);
      } else if (validCodes.length > 1) {
        filters.push(`${validCodes.length} locations`);
      }
    } else if (geoCode && geoCode !== "ALL_GEO") {
      filters.push(`Geo: ${geoCode}`);
    }

    // Add DEI filter
    if (Array.isArray(selectedDei)) {
      const validCodes = selectedDei.filter((c) => c !== "ALL_DEI" && c !== "");
      if (validCodes.length === 1) {
        filters.push(`DEI: ${validCodes[0]}`);
      } else if (validCodes.length > 1) {
        filters.push(`${validCodes.length} DEI categories`);
      }
    } else if (selectedDei && selectedDei !== "ALL_DEI") {
      filters.push(`DEI: ${selectedDei}`);
    }

    // Add item type filter
    if (Array.isArray(selectedItemType)) {
      const validTypes = selectedItemType.filter(
        (c) => c !== "ALL_ITEM_TYPES" && c !== "",
      );
      if (validTypes.length === 1) {
        filters.push(`Type: ${validTypes[0]}`);
      } else if (validTypes.length > 1) {
        filters.push(`${validTypes.length} item types`);
      }
    } else if (selectedItemType && selectedItemType !== "ALL_ITEM_TYPES") {
      filters.push(`Type: ${selectedItemType}`);
    }

    const statusSummary = describeStatuses(statusCodes);
    if (statusSummary) {
      filters.push(`Status: ${statusSummary}`);
    }

    // Add "Not available at" / "Never borrowed at" exclusions
    if (showExcludedLibrariesFilter) {
      const describeLocations = (prefix: string, values: string[]) => {
        const locations = [...new Set(
          values
            .flatMap((value) => String(value ?? "").split(","))
            .map((value) => value.trim())
            .filter((value) => value && value !== "NONE"),
        )];
        if (locations.length === 1) {
          filters.push(`${prefix}: ${locations[0]}`);
        } else if (locations.length > 1) {
          filters.push(`${prefix}: ${locations.length} locations`);
        }
      };
      describeLocations("Not available at", notAvailableAt);
      describeLocations("Never borrowed at", neverBorrowedAt);
    }

    return filters.length > 0 ? filters.join(", ") : "";
  };

  // Wrap handlers with type safety - updated to handle arrays
  const handleLibraryChange = (code: string | string[]) => {
    console.log("Library selected:", code);
    if (areSelectionValuesEqual(code, libraryCode)) {
      return;
    }
    onLibraryChange(code);
  };

  const handleCollectionChange = (code: string | string[]) => {
    console.log("Collection selected:", code);
    if (areSelectionValuesEqual(code, collectionCode)) {
      return;
    }
    onCollectionChange(code);
  };

  const handleNotAvailableAtChange = (value: string | string[]) => {
    const selectedValues = Array.isArray(value) ? value : value ? [value] : [];
    onNotAvailableAtChange?.(
      selectedValues.filter((code) => code && code !== "NONE"),
    );
  };

  const handleNeverBorrowedAtChange = (value: string | string[]) => {
    const selectedValues = Array.isArray(value) ? value : value ? [value] : [];
    onNeverBorrowedAtChange?.(
      selectedValues.filter((code) => code && code !== "NONE"),
    );
  };

  const getCollapsedSummary = (): string => {
    if (isExpanded || !libraryCode) return "";
    if (isBypassed) return " (Bypassed)";

    const filterSummary = getFilterSummary();
    const countText =
      itemCount !== null ? itemCount.total.toLocaleString() : "";

    if (filterSummary && countText) return ` (${filterSummary}, ${countText})`;
    if (filterSummary) return ` (${filterSummary})`;
    if (countText) return ` (${countText})`;
    return "";
  };

  return (
    <Panel
      style={themedStyles.container}
      title={panelTitle}
      summary={getCollapsedSummary()}
      collapsible
      expanded={isExpanded}
      onExpandedChange={handleExpandedChange}
      collapseAccessibilityLabel={
        isExpanded ? "Collapse library section" : "Expand library section"
      }
      headerAdornment={
        isBypassed ? (
          <View style={themedStyles.bypassIndicator}>
            <Ionicons name="eye-off" size={12} color={colours.warning} />
          </View>
        ) : null
      }
      headerActions={
        <>
          {/* Bypass button */}
          <IconButton
            icon={isBypassed ? "eye-off" : "eye"}
            accessibilityLabel={isBypassed ? "Restore filters" : "Bypass filters"}
            size="sm"
            variant={isBypassed ? "primary" : "ghost"}
            onPress={handleBypass}
            disabled={
              !hasFilterSelections() && statusCodes.length === 0 && !isBypassed
            }
          />

          {/* Clear button */}
          <IconButton
            icon="close"
            accessibilityLabel="Clear library and collection"
            size="sm"
            variant="ghost"
            onPress={handleClear}
            disabled={!hasSelections()}
          />
        </>
      }
    >
      <>
        {/* NEW: Show bypass notice when active */}
        {isBypassed && (
          <View style={themedStyles.bypassNotice}>
            <Ionicons name="eye-off" size={16} color={colours.warning} />
            <Text style={themedStyles.bypassNoticeText}>
              Library & Collection filters bypassed - showing all items
            </Text>
          </View>
        )}

        {/* NEW: Render inputs with bypass styling */}
        <View
          style={[
            isBypassed ? themedStyles.bypassedInputs : undefined,
            { pointerEvents: isBypassed ? "none" : "auto" },
          ]}
        >
          <View style={themedStyles.inputGroup}>
            {libraryCodesLoading ? (
              <View style={themedStyles.loadingContainer}>
                <ActivityIndicator size="small" color={colours.icon} />
                <Text style={themedStyles.loadingText}>
                  Loading libraries...
                </Text>
              </View>
            ) : (
              <CustomPicker
                value={libraryCode}
                onValueChange={handleLibraryChange}
                options={libraryCodes}
                label="Library"
                multiple={true} // Enable multi-select for libraries
                disabled={isBypassed}
              />
            )}
          </View>

          <View style={themedStyles.inputGroup}>
            {collectionCodesLoading ? (
              <View style={themedStyles.loadingContainer}>
                <ActivityIndicator size="small" color={colours.icon} />
                <Text style={themedStyles.loadingText}>
                  Loading collections...
                </Text>
              </View>
            ) : (
              <CustomPicker
                value={collectionCode}
                onValueChange={handleCollectionChange}
                options={collectionCodes}
                label="Collection"
                multiple={true} // Enable multi-select for collections
                disabled={isBypassed}
              />
            )}
          </View>

          {onStatusChange && (
            <View style={themedStyles.inputGroup}>
              <CustomPicker
                value={statusCodes.length > 0 ? statusCodes : [ALL_STATUSES]}
                onValueChange={(value) =>
                  onStatusChange(normalizeStatuses(value))
                }
                options={statusOptions}
                label="Status"
                multiple={true}
                disabled={isBypassed}
              />
            </View>
          )}

          {showExcludedLibrariesFilter &&
            onNotAvailableAtChange &&
            onNeverBorrowedAtChange && (
              <>
                <View style={themedStyles.inputGroup}>
                  {libraryCodesLoading ? (
                    <View style={themedStyles.loadingContainer}>
                      <ActivityIndicator size="small" color={colours.icon} />
                      <Text style={themedStyles.loadingText}>
                        Loading libraries...
                      </Text>
                    </View>
                  ) : (
                    <CustomPicker
                      value={notAvailableAt}
                      onValueChange={handleNotAvailableAtChange}
                      options={notAvailableLibraryOptions}
                      label="Not Available at"
                      multiple={true}
                      disabled={isBypassed}
                    />
                  )}
                </View>

                <View style={themedStyles.inputGroup}>
                  {transactionLocationCodesLoading ? (
                    <View style={themedStyles.loadingContainer}>
                      <ActivityIndicator size="small" color={colours.icon} />
                      <Text style={themedStyles.loadingText}>
                        Loading transaction locations...
                      </Text>
                    </View>
                  ) : transactionLocationCodesError ? (
                    <Text style={themedStyles.errorText}>
                      Could not load transaction locations:{" "}
                      {transactionLocationCodesError}
                    </Text>
                  ) : (
                    <CustomPicker
                      value={neverBorrowedAt}
                      onValueChange={handleNeverBorrowedAtChange}
                      options={neverBorrowedLocationOptions}
                      label="Never borrowed at"
                      multiple={true}
                      disabled={isBypassed}
                    />
                  )}
                </View>
              </>
            )}

          {showItemTypeFilter && (
            <View style={themedStyles.inputGroup}>
              {itemTypeLoading ? (
                <View style={themedStyles.loadingContainer}>
                  <ActivityIndicator size="small" color={colours.icon} />
                  <Text style={themedStyles.loadingText}>
                    Loading item types...
                  </Text>
                </View>
              ) : (
                <CustomPicker
                  value={selectedItemType}
                  onValueChange={(code) => {
                    if (onItemTypeChange) {
                      onItemTypeChange(code);
                    } else {
                      setSelectedItemType(code);
                    }
                  }}
                  options={itemTypeOptions}
                  label="Item Type"
                  multiple={true}
                  disabled={isBypassed}
                />
              )}
            </View>
          )}

          {showBisacFilter && (
            <View style={themedStyles.inputGroup}>
              {bisacLoading ? (
                <View style={themedStyles.loadingContainer}>
                  <ActivityIndicator size="small" color={colours.icon} />
                  <Text style={themedStyles.loadingText}>
                    Loading BISAC codes...
                  </Text>
                </View>
              ) : (
                <CustomPicker
                  value={bisacCode}
                  onValueChange={(code) => onBisacChange?.(code)}
                  options={bisacOptions}
                  label="BISAC"
                  multiple={true}
                  disabled={isBypassed}
                />
              )}
            </View>
          )}

          {showGeographicFilter && (
            <View style={themedStyles.inputGroup}>
              {geoLoading ? (
                <View style={themedStyles.loadingContainer}>
                  <ActivityIndicator size="small" color={colours.icon} />
                  <Text style={themedStyles.loadingText}>
                    Loading locations...
                  </Text>
                </View>
              ) : (
                <CustomPicker
                  value={geoCode}
                  onValueChange={(code) => onGeoChange?.(code)}
                  options={geoOptions}
                  label="Geography"
                  multiple={true}
                  disabled={isBypassed}
                />
              )}
            </View>
          )}

          {showDeiFilter && (
            <View style={themedStyles.inputGroup}>
              {deiLoading ? (
                <View style={themedStyles.loadingContainer}>
                  <ActivityIndicator size="small" color={colours.icon} />
                  <Text style={themedStyles.loadingText}>
                    Loading DEI categories...
                  </Text>
                </View>
              ) : (
                <CustomPicker
                  value={selectedDei}
                  onValueChange={(code) => {
                    if (onDeiChange) {
                      onDeiChange(code);
                    } else {
                      setSelectedDei(code);
                    }
                  }}
                  options={deiOptions}
                  label="DEI"
                  multiple={true}
                  disabled={isBypassed}
                />
              )}
            </View>
          )}
        </View>

        {/* Updated item count display with themed color */}
        {libraryCode && (
          <View style={themedStyles.countContainer}>
            {countLoading ? (
              <ActivityIndicator size="small" color={colours.primary} />
            ) : itemCount !== null ? (
              <View>
                <Text style={themedStyles.countText}>
                  {isBypassed
                    ? "Filters bypassed"
                    : `${itemCount.total.toLocaleString()} total items`}
                </Text>
                {!isBypassed && (
                  <View style={themedStyles.countBreakdown}>
                    <Text style={themedStyles.countDetailText}>
                      <Text style={themedStyles.availableCount}>
                        {itemCount.available.toLocaleString()} available
                      </Text>
                      {" • "}
                      <Text style={themedStyles.onLoanCount}>
                        {itemCount.onLoan.toLocaleString()} on loan
                      </Text>
                    </Text>
                  </View>
                )}
              </View>
            ) : (
              <Text style={themedStyles.countText}>
                {isBypassed ? "Filters bypassed" : "No items found"}
              </Text>
            )}
          </View>
        )}
      </>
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

// Update styles to accept colours as a parameter
const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    container: {
      marginVertical: 8,
    },
    inputGroup: {
      marginBottom: 16,
    },
    loadingContainer: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      padding: 10,
    },
    loadingText: {
      marginLeft: 10,
      fontSize: webTextSize(14),
      color: colours.text,
    },
    errorText: {
      fontSize: webTextSize(13),
      color: colours.warning,
      paddingHorizontal: 10,
      paddingVertical: 6,
    },
    countContainer: {
      alignItems: "center",
      paddingVertical: 8,
    },
    countText: {
      fontSize: webTextSize(14),
      fontWeight: "500",
      color: colours.text,
    },
    // New styles for the count breakdown
    countBreakdown: {
      marginTop: 4,
      flexDirection: "row",
      justifyContent: "center",
    },
    countDetailText: {
      fontSize: webTextSize(12),
      color: colours.text,
    },
    availableCount: {
      color: colours.text,
    },
    onLoanCount: {
      color: colours.text,
    },
    helpText: {
      fontSize: webTextSize(12),
      color: colours.text,
      fontStyle: "italic",
      textAlign: "center",
      marginTop: 8,
    },
    collapsedSummary: {
      color: colours.text,
      fontSize: webTextSize(13),
      marginTop: 8,
      fontStyle: "italic",
    },
    countDisplay: {
      fontSize: webTextSize(12),
      fontWeight: "600",
      marginLeft: 8,
    },
    headerButton: {
      padding: 6,
      borderRadius: 4,
      alignItems: "center",
      justifyContent: "center",
      minWidth: 28,
      minHeight: 28,
    },
    clearButton: {
      backgroundColor: colours.background,
      borderWidth: 1,
      borderColor: colours.border,
    },
    bypassButton: {
      backgroundColor: colours.background,
      borderWidth: 1,
      borderColor: colours.border,
    },
    bypassButtonActive: {
      backgroundColor: colours.warning,
      borderColor: colours.warning,
    },
    disabledButton: {
      opacity: 0.5,
    },
    bypassIndicator: {
      marginLeft: 4,
      alignItems: "center",
      justifyContent: "center",
    },
    bypassNotice: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colours.warningBackground,
      borderColor: colours.warning,
      borderWidth: 1,
      borderRadius: 6,
      padding: 8,
      marginBottom: 16,
    },
    bypassNoticeText: {
      marginLeft: 8,
      fontSize: webTextSize(12),
      color: colours.warning,
      fontWeight: "500",
    },
    bypassedText: {
      color: colours.warning,
      fontStyle: "italic",
    },
    bypassedInputs: {
      opacity: 0.6,
    },
  });

export default LibraryCollectionSelector;
