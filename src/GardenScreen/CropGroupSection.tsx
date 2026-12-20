import React from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { ComponentProps } from "react";
import { useTheme } from "../context/ThemeContext";
import { lightColours } from "../styles/colours";
import Badge from "../components/Badge";
import { getCropTypeIcon } from "../utils/cropType";
import type { CropGroup } from "./cropDisplay";

type IconName = ComponentProps<typeof Ionicons>["name"];

/** A collapsible group of crops (by type or creator) on the Garden screen. */
const CropGroupSection: React.FC<{
  group: CropGroup;
  collapsed: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}> = ({ group, collapsed, onToggle, children }) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  const icon = (
    group.kind === "type" ? getCropTypeIcon(group.label) : "person-outline"
  ) as IconName;
  const unsyncedCount = group.crops.filter((e) => e.isDirty === true).length;

  return (
    <View style={themedStyles.groupContainer}>
      <TouchableOpacity
        style={themedStyles.groupHeader}
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded: !collapsed }}
        accessibilityLabel={`${group.label}, ${group.crops.length} crop${
          group.crops.length === 1 ? "" : "s"
        }`}
      >
        <View style={themedStyles.groupTitleContainer}>
          <Ionicons
            name={icon}
            size={18}
            color={colours.text}
            style={themedStyles.groupIcon}
          />
          <Text style={themedStyles.groupTitle} numberOfLines={1}>
            {group.label}
          </Text>
          <Text style={themedStyles.groupCount}>({group.crops.length})</Text>
          {unsyncedCount > 0 && (
            <Badge
              label={`${unsyncedCount} unsynced`}
              uppercase
              size="xs"
              variant="solid"
              colour={colours.text}
              style={themedStyles.unsyncedBadge}
            />
          )}
        </View>
        <Ionicons
          name={collapsed ? "chevron-forward" : "chevron-down"}
          size={18}
          color={colours.text}
        />
      </TouchableOpacity>
      {!collapsed && <View style={themedStyles.groupBody}>{children}</View>}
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

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    groupContainer: {
      marginBottom: 12,
      borderRadius: 6,
      overflow: "hidden",
      backgroundColor: colours.panelBackground,
      borderColor: colours.border,
      borderWidth: 1,
    },
    groupHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      padding: isWeb ? 14 : 12,
      backgroundColor: colours.panelBackground,
      borderLeftWidth: 4,
      borderLeftColor: colours.text,
    },
    groupTitleContainer: {
      flexDirection: "row",
      alignItems: "center",
      flex: 1,
    },
    groupIcon: {
      marginRight: 8,
    },
    groupTitle: {
      flexShrink: 1,
      fontSize: webTextSize(15),
      fontWeight: "600",
      marginRight: 6,
      color: colours.text,
    },
    groupCount: {
      fontSize: webTextSize(14),
      color: colours.text,
    },
    unsyncedBadge: {
      marginLeft: 8,
      alignSelf: "center",
    },
    groupBody: {
      padding: isWeb ? 12 : 8,
      paddingTop: 4,
    },
  });

export default CropGroupSection;
