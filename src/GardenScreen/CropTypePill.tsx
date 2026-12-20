import React from "react";
import type { ComponentProps } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Badge from "../components/Badge";
import type { BadgeSize } from "../components/Badge";
import {
  getCropTypeIcon,
  normalizeCropTypeForGrouping,
} from "../utils/cropType";

type IoniconName = ComponentProps<typeof Ionicons>["name"];

type CropTypePillProps = {
  type?: string | null;
  size?: BadgeSize;
  /** Dark translucent background, for use on top of cover images. */
  onImage?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** Neutral pill naming a crop's type, with the type's icon. */
const CropTypePill: React.FC<CropTypePillProps> = ({
  type,
  size = "sm",
  onImage = false,
  style,
}) => {
  const label = normalizeCropTypeForGrouping(type);
  return (
    <Badge
      label={label}
      icon={getCropTypeIcon(type) as IoniconName}
      tone="neutral"
      variant={onImage ? "overlay" : "outline"}
      size={size}
      accessibilityLabel={`Type: ${label}`}
      style={style}
    />
  );
};

export default CropTypePill;
