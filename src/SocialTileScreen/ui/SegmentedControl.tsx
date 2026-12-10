import React from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ViewStyle,
} from "react-native";
import { useTheme } from "../../context/ThemeContext";
import {
  SPACING,
  BORDER_RADIUS,
  TYPOGRAPHY,
  OPACITY,
  TOUCH_TARGET,
} from "../../SocialTileScreen/DesignSystem";

interface SegmentOption<T> {
  value: T;
  label: string;
  icon?: React.ReactNode;
}

interface SegmentedControlProps<T> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  fullWidth?: boolean;
  style?: ViewStyle;
}

function SegmentedControl<T extends string | number>({
  options,
  value,
  onChange,
  fullWidth = true,
  style,
}: SegmentedControlProps<T>) {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  return (
    <View
      style={[
        themedStyles.container,
        fullWidth && themedStyles.fullWidth,
        style,
      ]}
    >
      {options.map((option, index) => {
        const isSelected = option.value === value;
        const isFirst = index === 0;
        const isLast = index === options.length - 1;

        return (
          <TouchableOpacity
            key={String(option.value)}
            onPress={() => onChange(option.value)}
            style={[
              themedStyles.segment,
              isSelected && themedStyles.segmentSelected,
              isFirst && themedStyles.segmentFirst,
              isLast && themedStyles.segmentLast,
              fullWidth && themedStyles.segmentFullWidth,
            ]}
            activeOpacity={OPACITY.pressed}
            accessibilityRole="button"
            accessibilityState={{ selected: isSelected }}
          >
            {option.icon && (
              <View style={themedStyles.icon}>{option.icon}</View>
            )}
            <Text
              style={[
                themedStyles.label,
                isSelected && themedStyles.labelSelected,
              ]}
            >
              {option.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = (colours: any) =>
  StyleSheet.create({
    container: {
      flexDirection: "row",
      backgroundColor: colours.background,
      borderRadius: BORDER_RADIUS.medium,
      borderWidth: 1,
      borderColor: colours.border,
      padding: SPACING.xs,
    },
    fullWidth: {
      flex: 1,
    },
    segment: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.sm,
      minHeight: TOUCH_TARGET.small,
      backgroundColor: "transparent",
    },
    segmentFullWidth: {
      flex: 1,
    },
    segmentSelected: {
      backgroundColor: colours.panelBackground,
      borderRadius: BORDER_RADIUS.small,
    },
    segmentFirst: {
      // No additional styles, handled by container border-radius
    },
    segmentLast: {
      // No additional styles, handled by container border-radius
    },
    icon: {
      marginRight: SPACING.xs,
    },
    label: {
      fontSize: TYPOGRAPHY.buttonSmall.fontSize,
      fontWeight: TYPOGRAPHY.buttonSmall.fontWeight,
      lineHeight: TYPOGRAPHY.buttonSmall.lineHeight,
      color: colours.text,
      opacity: 0.7,
      textAlign: "center",
    },
    labelSelected: {
      opacity: 1,
      fontWeight: "600",
    },
  });

export default SegmentedControl;
