import React from "react";
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  StyleSheet,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Button from "../components/Button";
import { Item } from "../types/types";
import { SearchParams } from "../context/SavedCrops";
import { useNavigation } from "@react-navigation/native";
import { StackNavigationProp } from "@react-navigation/stack";
import { RootStackParamList } from "../types/types";
import { Crop } from "../types/types";
import { useTheme } from "../context/ThemeContext";
import { lightColours } from "../styles/colours";
import {
  TractorIcon,
  PottedPlantIcon,
  ShapesIcon,
  BasketIcon,
  TrashIcon,
} from "phosphor-react-native";

interface CropActionModalProps {
  visible: boolean;
  selectedItem: Crop | null;
  onClose: () => void;
  onRename: () => void;
  onDelete: () => void;
  onExport?: () => void;
  onMove?: () => void; // Move / Copy crop to another garden
  onNotify?: () => void;
  /** Re-runs the crop's cultivation criteria. The Refresh action is hidden when undefined or the crop has none. */
  onRefresh?: () => void;
  /** Disables the Share button when the garden has never been synced (local-only). */
  isGardenLocalOnly?: boolean;
}

const THEME = {
  red: "#ed1c24",
  green: "#8cc63e",
  blue: "#0071bb",
  magenta: "#ec008c",
  gold: "#fdb814",
  lightGray: "#f2f2f2",
  teal: "#00a99d", // Added teal color for export button
};

const CropActionModal: React.FC<CropActionModalProps> = ({
  visible,
  selectedItem,
  onClose,
  onRename,
  onDelete,
  onExport,
  onMove,
  onNotify,
  onRefresh,
  isGardenLocalOnly = false,
}) => {
  // NEW: Use ThemeContext instead of useColorScheme
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  const navigation = useNavigation<StackNavigationProp<RootStackParamList>>();

  // NOW we can do conditional logic after all hooks are called
  if (!selectedItem) return null;

  const handleViewList = () => {
    const crop = selectedItem;

    // Otherwise use navigation (when used in other screens)
    navigation.navigate("Harvest", {
      cropId: crop.id,
    });

    onClose();
  };

  // HIDDEN: Development version navigation - keeping code for future use
  // const handleHarvestDev = () => {
  //   const crop = selectedItem;

  //   // Navigate to development version of Harvest screen
  //   navigation.navigate("HarvestDev", {
  //     crop: crop,
  //   });

  //   onClose();
  // };

  const handleCultivate = () => {
    const crop = selectedItem;
    if (crop.searchParams) {
      // Map the source to filterMode
      let filterMode: "weeding" | "find" | "transfer" = "transfer";

      if (crop.searchParams.source === "Weed") {
        filterMode = "weeding";
      } else if (crop.searchParams.source === "Find") {
        filterMode = "find";
      } else if (crop.searchParams.source === "Transfer") {
        filterMode = "transfer";
      }

      // Get navigation parameters
      const navParams = mapSearchParamsToNavParams(
        crop.searchParams,
        filterMode,
      );

      // Navigate to CultivateScreen with all parameters
      navigation.navigate("Cultivate" as any, navParams);

      onClose();
    }
  };

  const handleExport = () => {
    if (onExport) {
      onExport();
      onClose();
    }
  };

  const handleVisualise = () => {
    navigation.navigate("Visualise", { crop: selectedItem });
    onClose();
  };

  const handleMove = () => {
    if (onMove) {
      onMove();
      onClose();
    }
  };

  const handleNotify = () => {
    if (onNotify) {
      onNotify();
      onClose();
    }
  };

  // The parent closes this modal before prompting, so there is nothing to await here.
  const handleRefresh = () => {
    onRefresh?.();
  };

  const handleSocialTile = () => {
    navigation.navigate("SocialTileScreen", {
      crop: selectedItem,
      books: selectedItem.books ?? [],
    });
    onClose();
  };

  const mapSearchParamsToNavParams = (
    searchParams: SearchParams,
    filterMode: string,
  ) => {
    // Rest of the function remains the same
    const navParams: any = {
      editMode: true,
      initialFilterMode: filterMode,
      navId: Date.now(),

      // Pass library and collection codes if available
      ...(searchParams.libraryCode && {
        searchLibraryCode: searchParams.libraryCode,
      }),
      ...(searchParams.collectionCode && {
        searchCollectionCode: searchParams.collectionCode,
      }),
    };

    // Add filter-specific parameters based on mode
    if (filterMode === "weeding") {
      Object.assign(navParams, {
        ...(searchParams.filterType && { filterType: searchParams.filterType }),
        ...(searchParams.threshold && { threshold: searchParams.threshold }),
        ...(searchParams.inactiveMonths && {
          inactiveMonths: searchParams.inactiveMonths,
        }),
        ...(searchParams.yearsOld && { yearsOld: searchParams.yearsOld }),
        ...(searchParams.createdYears && {
          createdYears: searchParams.createdYears,
        }),
      });
    } else if (filterMode === "find") {
      Object.assign(navParams, {
        ...(searchParams.statusType && { statusType: searchParams.statusType }),
        ...(searchParams.inactiveWeeks && {
          inactiveWeeks: searchParams.inactiveWeeks,
        }),
      });
    } else if (filterMode === "transfer") {
      Object.assign(navParams, {
        ...(searchParams.minCharges && { minCharges: searchParams.minCharges }),
        ...(searchParams.inactiveMonths && {
          inactiveMonths: searchParams.inactiveMonths,
        }),
        ...(searchParams.createdYears && {
          createdYears: searchParams.createdYears,
        }),
      });
    }

    return navParams;
  };

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="fade"
      onRequestClose={onClose}
    >
      <TouchableOpacity
        style={themedStyles.modalOverlay}
        activeOpacity={1}
        onPress={onClose}
      >
        <View style={themedStyles.modalContent}>
          <Text style={themedStyles.modalTitle}>{selectedItem.name}</Text>

          <View style={themedStyles.buttonRow}>
            <TouchableOpacity
              style={themedStyles.gridButton}
              onPress={handleViewList}
            >
              <View
                style={[
                  themedStyles.iconCircle,
                  themedStyles.iconCircleDefault,
                ]}
              >
                <BasketIcon color={colours.icon} />
              </View>
              <Text style={themedStyles.buttonLabel}>Harvest</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={themedStyles.gridButton}
              onPress={onRename}
            >
              <View
                style={[
                  themedStyles.iconCircle,
                  themedStyles.iconCircleDefault,
                ]}
              >
                <Ionicons
                  name="create-outline"
                  size={24}
                  color={colours.icon}
                />
              </View>
              <Text style={themedStyles.buttonLabel}>Rename</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={themedStyles.gridButton}
              onPress={handleExport}
              disabled={!onExport}
            >
              <View
                style={[
                  themedStyles.iconCircle,
                  themedStyles.iconCircleDefault,
                  !onExport && themedStyles.iconCircleDisabled,
                ]}
              >
                <PottedPlantIcon color={colours.icon} />
              </View>
              <Text
                style={[
                  themedStyles.buttonLabel,
                  !onExport && themedStyles.buttonLabelDisabled,
                ]}
              >
                Export
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={themedStyles.gridButton}
              onPress={handleMove}
              disabled={!onMove}
            >
              <View
                style={[
                  themedStyles.iconCircle,
                  themedStyles.iconCircleDefault,
                  !onMove && themedStyles.iconCircleDisabled,
                ]}
              >
                <TractorIcon color={colours.icon} />
              </View>
              <Text
                style={[
                  themedStyles.buttonLabel,
                  !onMove && themedStyles.buttonLabelDisabled,
                ]}
              >
                Move
              </Text>
            </TouchableOpacity>

            {selectedItem.cultivation && onRefresh && (
              <TouchableOpacity
                style={themedStyles.gridButton}
                onPress={handleRefresh}
              >
                <View
                  style={[
                    themedStyles.iconCircle,
                    themedStyles.iconCircleDefault,
                  ]}
                >
                  <Ionicons name="refresh" size={24} color={colours.icon} />
                </View>
                <Text style={themedStyles.buttonLabel}>Refresh</Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={themedStyles.gridButton}
              onPress={handleNotify}
              disabled={!onNotify || isGardenLocalOnly}
            >
              <View
                style={[
                  themedStyles.iconCircle,
                  themedStyles.iconCircleDefault,
                  (!onNotify || isGardenLocalOnly) &&
                    themedStyles.iconCircleDisabled,
                ]}
              >
                <Ionicons
                  name="share-social-outline"
                  size={24}
                  color={colours.icon}
                />
              </View>
              <Text
                style={[
                  themedStyles.buttonLabel,
                  (!onNotify || isGardenLocalOnly) &&
                    themedStyles.buttonLabelDisabled,
                ]}
              >
                Share
              </Text>
            </TouchableOpacity>

            {/*<TouchableOpacity
              style={themedStyles.gridButton}
              onPress={handleVisualise}
            >
              <View
                style={[
                  themedStyles.iconCircle,
                  themedStyles.iconCircleDefault,
                ]}
              >
                <Ionicons name="eye-outline" size={24} color={colours.icon} />
              </View>
              <Text style={themedStyles.buttonLabel}>Visualise</Text>
            </TouchableOpacity>*/}

            <TouchableOpacity
              style={themedStyles.gridButton}
              onPress={handleSocialTile}
            >
              <View
                style={[
                  themedStyles.iconCircle,
                  themedStyles.iconCircleDefault,
                ]}
              >
                <ShapesIcon color={colours.icon} />
              </View>
              <Text style={themedStyles.buttonLabel}>Social Tile</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={themedStyles.gridButton}
              onPress={onDelete}
            >
              <View
                style={[
                  themedStyles.iconCircle,
                  themedStyles.iconCircleDefault,
                ]}
              >
                <TrashIcon color={colours.warning} />
              </View>
              <Text style={themedStyles.buttonLabel}>Delete</Text>
            </TouchableOpacity>
          </View>

          <Button
            label="Cancel"
            variant="neutral"
            size="md"
            fullWidth
            style={themedStyles.closeButton}
            onPress={onClose}
          />
        </View>
      </TouchableOpacity>
    </Modal>
  );
};

// Update styles to accept colours as a parameter
const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    modalOverlay: {
      flex: 1,
      backgroundColor: "rgba(0, 0, 0, 0.5)",
      justifyContent: "center",
      alignItems: "center",
    },
    modalTitle: {
      fontSize: 18,
      fontWeight: "bold",
      color: colours.text,
      marginBottom: 16,
      textAlign: "center",
    },
    closeButton: {
      marginTop: 8,
    },
    iconCircleDefault: {
      backgroundColor: colours.panelBackground,
      borderColor: colours.border,
      borderWidth: 1,
    },
    modalContent: {
      width: "85%",
      backgroundColor: colours.panelBackground,
      borderColor: colours.border,
      borderWidth: 1,
      borderRadius: 12,
      padding: 16,
      alignItems: "center",
      ...(Platform.OS !== "web"
        ? {
            elevation: 5,
          }
        : null),
    },
    buttonRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "center",
      width: "100%",
      marginBottom: 8,
    },
    gridButton: {
      flex: 1,
      minWidth: 70,
      alignItems: "center",
      paddingVertical: 4,
    },
    iconCircle: {
      width: 56,
      height: 56,
      borderRadius: 28,
      justifyContent: "center",
      alignItems: "center",
      marginBottom: 8,
    },
    buttonLabel: {
      fontSize: 14,
      color: colours.text,
      textAlign: "center",
    },
    buttonLabelDisabled: {
      color: colours.idleText,
    },
    iconCircleDisabled: {
      opacity: 0.35,
    },
  });

export default CropActionModal;
