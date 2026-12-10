import React from "react";
import Button, { IconButton } from "../components/Button";
import { View, Platform } from "react-native";
import type { GaugeStyles } from "./TargetsSummaryGaugeCards";

type Props = {
  editLabel: string;
  cropLabel: string;
  onEdit?: () => void;
  onCrop: () => void;
  cropDisabled: boolean;
  /** Why the crop action is unavailable; announced as a hint and shown as a web tooltip. */
  cropDisabledReason?: string | null;
  /** What the crop will contain; announced as a hint and shown as a web tooltip while the crop is available. */
  cropHint?: string | null;
  tabletCompact: boolean;
  themed: GaugeStyles;
};

/** Footer shared by the metric, collection and library cards. Edit is omitted when unavailable. */
const CardActions: React.FC<Props> = ({
  editLabel,
  cropLabel,
  onEdit,
  onCrop,
  cropDisabled,
  cropDisabledReason,
  cropHint,
  tabletCompact,
  themed,
}) => {
  const hint = cropDisabledReason || cropHint;
  const reasonProps = hint
    ? { accessibilityHint: hint, ...(Platform.OS === "web" ? { title: hint } : {}) }
    : {};
  return (
    <View style={[themed.metricCardFooter, tabletCompact && themed.tabletCardAction]}>
      {tabletCompact ? (
        <>
          {onEdit && (
            <IconButton
              icon="create-outline"
              size="sm"
              variant="secondary"
              onPress={onEdit}
              accessibilityLabel={editLabel}
              style={themed.metricCardFooterButton}
            />
          )}
          <IconButton
            icon="leaf-outline"
            size="sm"
            onPress={onCrop}
            disabled={cropDisabled}
            accessibilityLabel={cropLabel}
            {...reasonProps}
            style={themed.metricCardFooterButton}
          />
        </>
      ) : (
        <>
          {onEdit && (
            <Button
              label="Edit limits"
              icon="create-outline"
              variant="secondary"
              size="sm"
              onPress={onEdit}
              accessibilityLabel={editLabel}
              style={themed.metricCardFooterButton}
            />
          )}
          <Button
            label="Create crop"
            icon="leaf-outline"
            size="sm"
            onPress={onCrop}
            disabled={cropDisabled}
            accessibilityLabel={cropLabel}
            {...reasonProps}
            style={themed.metricCardFooterButton}
          />
        </>
      )}
    </View>
  );
};

export default CardActions;
