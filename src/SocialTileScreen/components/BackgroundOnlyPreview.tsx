import React from "react";
import { View } from "react-native";
import CollageContainer from "./CollageContainer";

interface BackgroundOnlyPreviewProps {
  width: number;
  height: number;
  backgroundColors: string[];
  backgroundType: "gradient" | "image";
  gradientDirection: "horizontal" | "vertical" | "diagonal" | "radial";
  backgroundImage: string | null;
}

/**
 * Renders only the background of a collage tile — no covers, no text —
 * at the given pixel dimensions. Used in Step 1 (resolution) and Step 2
 * (background) where the cover imagery is irrelevant.
 */
const BackgroundOnlyPreview: React.FC<BackgroundOnlyPreviewProps> = ({
  width,
  height,
  backgroundColors,
  backgroundType,
  gradientDirection,
  backgroundImage,
}) => {
  if (width < 4 || height < 4) return null;
  return (
    <View style={{ overflow: "hidden", borderRadius: 8 }}>
      <CollageContainer
        collageWidth={width}
        collageHeight={height}
        backgroundType={backgroundType}
        backgroundColors={backgroundColors}
        backgroundImage={backgroundImage}
        gradientDirection={gradientDirection}
      />
    </View>
  );
};

export default BackgroundOnlyPreview;
