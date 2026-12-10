import React from "react";
import { Platform, StyleSheet, View } from "react-native";
import type { StyleProp, ViewStyle } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Badge from "../../components/Badge";
import type { BadgeShape } from "../../components/Badge";
import { mixColour } from "../../components/ui/controlTokens";
import { useTheme } from "../../context/ThemeContext";
import { HEALTH_REASON_LABELS } from "../../types/types";
import type { HealthReason, TitlePresenceAvailability } from "../../types/types";
import type { BadgeConfig, BadgeSettings } from "../../types/badgeSettings";
import { getLibraryColor } from "../hooks/useBookAvailabilityLookup";

type IoniconName = React.ComponentProps<typeof Ionicons>["name"];

interface BookBadgeOverlayProps {
  /** Master gate: when false nothing is rendered, whatever the per-badge settings say. */
  showBadges: boolean;
  badgeSettings: BadgeSettings;
  status?: string;
  isOnlyItemRemaining: boolean;
  availability?: TitlePresenceAvailability[];
  healthReasons?: HealthReason[];
  /** Recent checkout count, shown as a number in the top-right when the checkouts badge is enabled. */
  checkoutCount?: number;
  hasBarcode?: boolean;
}

const SOLID_BORDER = "rgba(255, 255, 255, 0.35)";
const FROSTED_BACKGROUND = "rgba(15, 23, 42, 0.78)";
const FROSTED_BORDER = "rgba(255, 255, 255, 0.28)";

interface RoleBadgeProps {
  label: string;
  config: BadgeConfig;
  shape: BadgeShape;
  colour: string;
  icon?: IoniconName;
  uppercase?: boolean;
  backingColour: string;
  wrapperStyle?: StyleProp<ViewStyle>;
  badgeStyle?: StyleProp<ViewStyle>;
}

const RoleBadge: React.FC<RoleBadgeProps> = ({
  label,
  config,
  shape,
  colour,
  icon,
  uppercase = false,
  backingColour,
  wrapperStyle,
  badgeStyle,
}) => {
  const radius = shape === "pill" ? 999 : 8;
  const needsBacking = config.style === "outline" || config.style === "tinted";

  const variant =
    config.style === "solid"
      ? "solid"
      : config.style === "frosted"
        ? "overlay"
        : config.style === "outline"
          ? "outline"
          : "subtle";

  const appearanceStyle: StyleProp<ViewStyle> =
    config.style === "solid"
      ? styles.solidBadge
      : config.style === "frosted"
        ? styles.frostedBadge
        : config.style === "outline"
          ? styles.outlineBadge
          : undefined;

  const badge = (
    <Badge
      label={label}
      variant={variant}
      size={config.size}
      shape={shape}
      colour={config.style === "frosted" ? undefined : colour}
      icon={icon}
      uppercase={uppercase}
      style={[
        appearanceStyle,
        !needsBacking && styles.badgeShadow,
        badgeStyle,
      ]}
    />
  );

  if (!needsBacking) {
    return badge;
  }

  // Translucent card-surface backing keeps outline/tinted badges readable over busy covers
  return (
    <View
      style={[
        styles.badgeShadow,
        { backgroundColor: backingColour, borderRadius: radius },
        wrapperStyle,
      ]}
    >
      {badge}
    </View>
  );
};

/**
 * Renders every gallery cover badge (status, final copy, library availability,
 * health reasons) with role-based styling and per-badge size/style settings.
 */
const BookBadgeOverlay: React.FC<BookBadgeOverlayProps> = ({
  showBadges,
  badgeSettings,
  status,
  isOnlyItemRemaining,
  availability,
  healthReasons,
  checkoutCount,
  hasBarcode = false,
}) => {
  const { colours } = useTheme();

  if (!showBadges) {
    return null;
  }

  const showStatus = badgeSettings.status.enabled && !!status;
  const showOnlyCopy = badgeSettings.onlyCopy.enabled && isOnlyItemRemaining;
  const libraries = badgeSettings.libraryAvailability.enabled
    ? (availability ?? [])
    : [];
  const reasons = badgeSettings.healthReasons.enabled
    ? (healthReasons ?? [])
    : [];
  const showCheckouts =
    badgeSettings.checkouts.enabled && checkoutCount !== undefined;

  if (
    !showStatus &&
    !showOnlyCopy &&
    !libraries.length &&
    !reasons.length &&
    !showCheckouts
  ) {
    return null;
  }

  const backingColour = mixColour(
    colours.panelBackground,
    92,
    "rgba(255, 255, 255, 0.92)",
  );
  // Dropping the icon when several libraries share a card lets pills pair up per row
  const omitLibraryIcon = libraries.length >= 2;

  return (
    <View
      style={[styles.overlay, hasBarcode && styles.overlayAboveBarcode]}
      pointerEvents="none"
    >
      <View style={styles.topStack}>
        {showStatus && (
          <RoleBadge
            label={status!}
            config={badgeSettings.status}
            shape="rounded"
            colour={status === "ON-LOAN" ? colours.idleText : colours.text}
            icon={status === "ON-LOAN" ? "time-outline" : "pricetag-outline"}
            backingColour={backingColour}
            wrapperStyle={styles.fullWidth}
            badgeStyle={styles.fullWidth}
          />
        )}
        {showOnlyCopy && (
          <RoleBadge
            label="Only Copy"
            config={badgeSettings.onlyCopy}
            shape="pill"
            colour={colours.quaternary}
            icon="alert-circle"
            backingColour={backingColour}
            wrapperStyle={styles.fullWidth}
            badgeStyle={styles.fullWidth}
          />
        )}
      </View>

      {(showCheckouts || reasons.length > 0) && (
        <View style={styles.reasonOverlay}>
          {showCheckouts && (
            <RoleBadge
              label={String(checkoutCount)}
              config={badgeSettings.checkouts}
              shape="rounded"
              colour={colours.text}
              backingColour={backingColour}
              wrapperStyle={styles.selfEnd}
              badgeStyle={styles.selfEnd}
            />
          )}
          {reasons.map((reason) => (
            <RoleBadge
              key={reason}
              label={HEALTH_REASON_LABELS[reason]}
              config={badgeSettings.healthReasons}
              shape="rounded"
              colour={colours.warning}
              uppercase
              backingColour={backingColour}
              wrapperStyle={styles.selfEnd}
              badgeStyle={styles.selfEnd}
            />
          ))}
        </View>
      )}

      {libraries.length > 0 && (
        <View style={styles.libraryRow}>
          {libraries.map((library) => (
            <RoleBadge
              key={library.libraryCode}
              label={`${library.libraryCode.slice(0, 3).toUpperCase()}: ${library.available}/${library.available + library.onLoan}`}
              config={badgeSettings.libraryAvailability}
              shape="pill"
              colour={getLibraryColor(library.libraryCode)}
              icon={omitLibraryIcon ? undefined : "library-outline"}
              backingColour={backingColour}
              wrapperStyle={styles.libraryBadge}
              badgeStyle={styles.libraryBadge}
            />
          ))}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  overlay: {
    position: "absolute",
    top: 6,
    left: 6,
    right: 6,
    bottom: 6,
    justifyContent: "space-between",
    zIndex: 10,
  },
  overlayAboveBarcode: {
    bottom: 24,
  },
  topStack: {
    alignItems: "stretch",
    gap: 4,
    // Clears the selection control in the top-right corner
    paddingRight: 20,
  },
  fullWidth: {
    alignSelf: "stretch",
    justifyContent: "center",
  },
  reasonOverlay: {
    position: "absolute",
    top: 0,
    // Cancels the overlay's 6px inset so the badges sit flush with the cover edge
    right: -6,
    alignItems: "flex-end",
    gap: 4,
  },
  selfEnd: {
    alignSelf: "flex-end",
  },
  libraryRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 4,
  },
  libraryBadge: {
    flexGrow: 1,
    alignSelf: "stretch",
    justifyContent: "center",
  },
  solidBadge: {
    borderColor: SOLID_BORDER,
  },
  frostedBadge: {
    backgroundColor: FROSTED_BACKGROUND,
    borderColor: FROSTED_BORDER,
  },
  outlineBadge: {
    borderWidth: 1.5,
  },
  badgeShadow: {
    ...(Platform.OS !== "web"
      ? {
          elevation: 2,
          shadowColor: "#000",
          shadowOffset: { width: 0, height: 1 },
          shadowOpacity: 0.25,
          shadowRadius: 2,
        }
      : null),
  },
});

export default BookBadgeOverlay;
