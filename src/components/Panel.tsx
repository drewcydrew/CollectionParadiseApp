import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  processColor,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type { StyleProp, ViewProps, ViewStyle } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../context/ThemeContext";

const isWeb = Platform.OS === "web";
const REVEAL_DURATION = 160;
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";
const WEB_PANEL_SHADOW =
  "0px 1px 2px rgba(0, 0, 0, 0.04), 0px 4px 12px rgba(0, 0, 0, 0.06)";

type WebStyle = ViewStyle & {
  transitionProperty?: string;
  transitionDuration?: string;
  transitionTimingFunction?: string;
};

const mixColour = (colour: string, percentage: number, fallback: string) => {
  const processed = processColor(colour);
  if (typeof processed !== "number") return fallback;

  const red = (processed >>> 16) & 255;
  const green = (processed >>> 8) & 255;
  const blue = processed & 255;
  const alpha = ((processed >>> 24) & 255) / 255;
  return `rgba(${red}, ${green}, ${blue}, ${(alpha * percentage) / 100})`;
};

type PanelCollapseProps =
  | {
      collapsible: true;
      title: string;
      expanded: boolean;
      onExpandedChange: (expanded: boolean) => void;
      collapseAccessibilityLabel?: string;
    }
  | {
      collapsible?: false;
      expanded?: never;
      onExpandedChange?: never;
      collapseAccessibilityLabel?: never;
    };

export type PanelProps = ViewProps &
  PanelCollapseProps & {
    title?: string;
    summary?: string;
    headerAdornment?: React.ReactNode;
    titleAdornment?: React.ReactNode;
    headerActions?: React.ReactNode;
    collapsedHeaderContent?: React.ReactNode;
    contentStyle?: StyleProp<ViewStyle>;
    elevated?: boolean;
  };

export default function Panel({
  children,
  title,
  summary,
  headerAdornment,
  titleAdornment,
  headerActions,
  collapsedHeaderContent,
  contentStyle,
  elevated = true,
  collapsible,
  expanded,
  onExpandedChange,
  collapseAccessibilityLabel,
  style,
  ...viewProps
}: PanelProps) {
  const { colours } = useTheme();
  const [hovered, setHovered] = useState(false);
  const [pressed, setPressed] = useState(false);
  const [focused, setFocused] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(() =>
    isWeb && typeof window !== "undefined" && window.matchMedia
      ? window.matchMedia(REDUCED_MOTION_QUERY).matches
      : false,
  );
  const contentVisible = !collapsible || Boolean(expanded);
  const previouslyVisible = useRef(contentVisible);
  const revealOpacity = useRef(new Animated.Value(1)).current;
  const hasBody = React.Children.toArray(children).length > 0;

  useEffect(() => {
    if (!isWeb || typeof window === "undefined" || !window.matchMedia) return;
    const media = window.matchMedia(REDUCED_MOTION_QUERY);
    const updateMotionPreference = () => setReduceMotion(media.matches);
    updateMotionPreference();
    media.addEventListener("change", updateMotionPreference);
    return () => media.removeEventListener("change", updateMotionPreference);
  }, []);

  useLayoutEffect(() => {
    const shouldReveal =
      isWeb &&
      collapsible &&
      contentVisible &&
      !previouslyVisible.current &&
      !reduceMotion;
    previouslyVisible.current = contentVisible;
    if (!isWeb) return;

    revealOpacity.stopAnimation();
    revealOpacity.setValue(shouldReveal ? 0 : 1);
    if (!shouldReveal) return;

    const animation = Animated.timing(revealOpacity, {
      toValue: 1,
      duration: REVEAL_DURATION,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [collapsible, contentVisible, reduceMotion, revealOpacity]);

  const chevronMotion: WebStyle | undefined = isWeb
    ? {
        transform: [{ rotate: expanded ? "90deg" : "0deg" }],
        transitionProperty: "transform",
        transitionDuration: reduceMotion ? "0ms" : `${REVEAL_DURATION}ms`,
        transitionTimingFunction: "ease-out",
      }
    : undefined;
  const hasHeader = Boolean(
    title ||
    summary ||
    headerAdornment ||
    titleAdornment ||
    headerActions ||
    collapsedHeaderContent,
  );
  const surfaceInteraction: WebStyle | undefined = isWeb
    ? {
        boxShadow: `${elevated ? `${WEB_PANEL_SHADOW}, ` : ""}inset 0 0 0 100vmax ${
          pressed
            ? mixColour(colours.text, 4, "transparent")
            : hovered
              ? mixColour(colours.text, 2, "transparent")
              : "transparent"
        }`,
        transitionProperty: "box-shadow",
        transitionDuration: reduceMotion ? "0ms" : "140ms",
        transitionTimingFunction: "ease-out",
      }
    : undefined;
  const headerText = (
    <View style={styles.textBlock}>
      {(title || titleAdornment) && (
        <View style={styles.titleRow}>
          {title ? (
            <Text style={[styles.title, { color: colours.text }]}>{title}</Text>
          ) : null}
          {titleAdornment ? (
            <View style={styles.titleAdornment}>{titleAdornment}</View>
          ) : null}
        </View>
      )}
      {summary ? (
        <Text
          style={[styles.summary, isWeb && { color: colours.textSecondary }]}
        >
          {summary}
        </Text>
      ) : null}
    </View>
  );

  const headerContent = (
    <View style={styles.headerContentWrapper}>
      <View style={styles.headerContentRow}>
        {collapsible && (
          <View style={[styles.chevron, chevronMotion]}>
            <Ionicons
              name={
                isWeb
                  ? "chevron-forward"
                  : expanded
                    ? "chevron-down"
                    : "chevron-forward"
              }
              size={18}
              color={colours.text}
            />
          </View>
        )}
        {headerAdornment ? (
          <View style={styles.adornment}>{headerAdornment}</View>
        ) : null}
        {(title || summary) && headerText}
      </View>
      {collapsible && !expanded && collapsedHeaderContent ? (
        <View style={styles.collapsedHeaderContent}>
          {collapsedHeaderContent}
        </View>
      ) : null}
    </View>
  );

  return (
    <View
      {...viewProps}
      onPointerEnter={
        isWeb && !collapsible
          ? (event) => {
              if (event.nativeEvent.pointerType !== "touch") setHovered(true);
              viewProps.onPointerEnter?.(event);
            }
          : viewProps.onPointerEnter
      }
      onPointerLeave={
        isWeb && !collapsible
          ? (event) => {
              setHovered(false);
              viewProps.onPointerLeave?.(event);
            }
          : viewProps.onPointerLeave
      }
      style={[
        styles.surface,
        {
          backgroundColor: colours.panelBackground,
          borderColor: isWeb
            ? mixColour(colours.border, 45, colours.border)
            : colours.border,
        },
        elevated && styles.shadow,
        surfaceInteraction,
        style,
      ]}
    >
      {hasHeader && (
        <View
          style={[
            styles.header,
            isWeb && { marginBottom: contentVisible && hasBody ? 12 : 0 },
          ]}
        >
          {collapsible ? (
            <Pressable
              style={() => {
                const interactionStyle: WebStyle | undefined = isWeb
                  ? {
                      cursor: "pointer",
                      borderRadius: 4,
                      outlineStyle: "solid",
                      outlineWidth: focused ? 2 : 0,
                      outlineOffset: 3,
                      outlineColor: colours.primary,
                    }
                  : undefined;
                return [styles.titleContainer, interactionStyle];
              }}
              onHoverIn={isWeb ? () => setHovered(true) : undefined}
              onHoverOut={isWeb ? () => setHovered(false) : undefined}
              onPressIn={isWeb ? () => setPressed(true) : undefined}
              onPressOut={isWeb ? () => setPressed(false) : undefined}
              onPointerDown={isWeb ? () => setFocused(false) : undefined}
              onFocus={
                isWeb
                  ? (event) => {
                      const target =
                        event.currentTarget as unknown as HTMLElement;
                      setFocused(
                        typeof target.matches === "function" &&
                          target.matches(":focus-visible"),
                      );
                    }
                  : undefined
              }
              onBlur={isWeb ? () => setFocused(false) : undefined}
              onPress={() => onExpandedChange(!expanded)}
              accessibilityRole="button"
              accessibilityLabel={
                collapseAccessibilityLabel ||
                `${expanded ? "Collapse" : "Expand"} ${title}`
              }
              accessibilityState={{ expanded }}
            >
              {headerContent}
            </Pressable>
          ) : (
            <View style={styles.titleContainer}>{headerContent}</View>
          )}
          {headerActions != null && (
            <View style={styles.actions}>{headerActions}</View>
          )}
        </View>
      )}
      {contentVisible &&
        (isWeb && collapsible ? (
          <Animated.View style={[contentStyle, { opacity: revealOpacity }]}>
            {children}
          </Animated.View>
        ) : contentStyle ? (
          <View style={contentStyle}>{children}</View>
        ) : (
          children
        ))}
    </View>
  );
}

const styles = StyleSheet.create({
  surface: {
    padding: Platform.OS === "web" ? 20 : 16,
    borderRadius: 8,
    borderWidth: 1,
  },
  shadow:
    Platform.OS === "web"
      ? {
          boxShadow: WEB_PANEL_SHADOW,
        }
      : {
          shadowColor: "#000",
          shadowOffset: { width: 0, height: 1 },
          shadowOpacity: 0.2,
          shadowRadius: 2,
          elevation: 2,
        },
  header: {
    flexDirection: "row",
    ...(isWeb ? { flexWrap: "wrap" as const, rowGap: 8 } : null),
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 16,
  },
  titleContainer: {
    flexDirection: "row",
    alignItems: "flex-start",
    flex: 1,
    minWidth: 0,
    marginRight: 8,
    ...(isWeb ? { flexBasis: 180 } : null),
  },
  chevron: {
    marginRight: 8,
    marginTop: 2,
  },
  headerContentWrapper: {
    flex: 1,
    minWidth: 0,
  },
  headerContentRow: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    minWidth: 0,
  },
  collapsedHeaderContent: {
    width: "100%",
    marginTop: 8,
  },
  textBlock: {
    flex: 1,
    minWidth: 0,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
  },
  titleAdornment: {
    marginLeft: 8,
  },
  adornment: {
    marginRight: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontSize: Platform.OS === "web" ? 17 : 16,
    fontWeight: "600",
    flexWrap: "wrap",
  },
  summary: {
    fontSize: 14,
    fontWeight: "400",
    marginTop: 2,
  },
  actions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexShrink: 0,
  },
});
