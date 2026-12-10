import React, { createContext, useContext } from "react";
import { StyleSheet, View } from "react-native";
import type { StyleProp, ViewProps, ViewStyle } from "react-native";
import { useTheme } from "../context/ThemeContext";
import { CONTROL_RADIUS, isWeb, mixColour } from "./ui/controlTokens";

const ButtonGroupContext = createContext(false);

/** True when rendered inside a ButtonGroup; grouped controls drop their own border/radius. */
export const useInButtonGroup = () => useContext(ButtonGroupContext);

export const groupedControlStyle: ViewStyle = {
  borderWidth: 0,
  borderRadius: 0,
};

export type ButtonGroupProps = ViewProps & {
  style?: StyleProp<ViewStyle>;
};

/**
 * Segmented container for Buttons / Chips: one shared outline and radius,
 * with hairline dividers between segments.
 */
export default function ButtonGroup({
  children,
  style,
  ...viewProps
}: ButtonGroupProps) {
  const { colours } = useTheme();
  const borderColour = isWeb
    ? mixColour(colours.border, 70, colours.border)
    : colours.border;
  const items = React.Children.toArray(children).filter(Boolean);

  return (
    <View
      {...viewProps}
      style={[styles.group, { borderColor: borderColour }, style]}
    >
      <ButtonGroupContext.Provider value={true}>
        {items.map((child, index) => (
          <React.Fragment key={index}>
            {index > 0 && (
              <View
                style={[styles.divider, { backgroundColor: borderColour }]}
              />
            )}
            {child}
          </React.Fragment>
        ))}
      </ButtonGroupContext.Provider>
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    flexDirection: "row",
    alignItems: "stretch",
    borderWidth: 1,
    borderRadius: CONTROL_RADIUS,
    overflow: "hidden",
  },
  divider: {
    width: 1,
  },
});
