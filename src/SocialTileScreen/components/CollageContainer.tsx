import React, { forwardRef, useMemo } from "react";
import { StyleSheet, View, Image, Platform } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Svg, {
  Defs,
  RadialGradient as SvgRadialGradient,
  Stop,
  Rect,
} from "react-native-svg";
import { GradientDirection } from "./ColorSelectionPanel";
import { useSocialTile } from "../context/SocialTileContext";

interface CollageContainerProps {
  children?: React.ReactNode;
  collageWidth: number;
  collageHeight: number;
  backgroundType: "gradient" | "image";
  backgroundColors: string[];
  backgroundImage: string | null;
  gradientDirection: GradientDirection;
}

const CollageContainer = forwardRef<View, CollageContainerProps>(
  (
    {
      children,
      collageWidth,
      collageHeight,
      backgroundType,
      backgroundColors,
      backgroundImage,
      gradientDirection,
    },
    ref,
  ) => {
    const { backgroundImageFit } = useSocialTile();
    const getGradientStart = (direction: GradientDirection) => {
      switch (direction) {
        case "horizontal":
          return { x: 0, y: 0 };
        case "vertical":
          return { x: 0, y: 0 };
        case "diagonal":
          return { x: 0, y: 0 };
        default:
          return { x: 0, y: 0 };
      }
    };

    const getGradientEnd = (direction: GradientDirection) => {
      switch (direction) {
        case "horizontal":
          return { x: 1, y: 0 };
        case "vertical":
          return { x: 0, y: 1 };
        case "diagonal":
          return { x: 1, y: 1 };
        default:
          return { x: 1, y: 0 };
      }
    };

    // LinearGradient requires at least two stops; retain a defensive fallback
    // for empty background state while rendering single colors separately.
    const gradientColors: [string, string, ...string[]] = useMemo(() => {
      if (backgroundColors.length >= 2) {
        return backgroundColors as [string, string, ...string[]];
      }
      return ["#ffffff", "#f0f0f0"];
    }, [backgroundColors]);

    if (backgroundType === "image" && backgroundImage) {
      return (
        <View
          ref={ref}
          style={[
            styles.collageContainer,
            {
              width: collageWidth,
              height: collageHeight,
            },
          ]}
          {...(Platform.OS === "web" && {
            id: "collage-container",
            "data-html2canvas-ignore": "false",
            "data-testid": "collage-container",
          })}
        >
          <Image
            source={{ uri: backgroundImage }}
            style={styles.backgroundImage}
            resizeMode={backgroundImageFit}
          />
          {children}
        </View>
      );
    } else if (backgroundColors.length === 1) {
      return (
        <View
          ref={ref}
          style={[
            styles.collageContainer,
            {
              width: collageWidth,
              height: collageHeight,
              backgroundColor: backgroundColors[0],
            },
          ]}
          {...(Platform.OS === "web" && {
            id: "collage-container",
            "data-html2canvas-ignore": "false",
            "data-testid": "collage-container",
          })}
        >
          {children}
        </View>
      );
    } else if (gradientDirection === "radial") {
      // Radial gradient via react-native-svg
      const stopOffsets = gradientColors.map((_, i) =>
        gradientColors.length === 1
          ? "0%"
          : `${Math.round((i / (gradientColors.length - 1)) * 100)}%`,
      );
      return (
        <View
          ref={ref}
          style={[
            styles.collageContainer,
            {
              width: collageWidth,
              height: collageHeight,
            },
          ]}
          {...(Platform.OS === "web" && {
            id: "collage-container",
            "data-html2canvas-ignore": "false",
            "data-testid": "collage-container",
          })}
        >
          <Svg
            width={collageWidth}
            height={collageHeight}
            viewBox={`0 0 ${collageWidth} ${collageHeight}`}
            style={{ position: "absolute", top: 0, left: 0 }}
          >
            <Defs>
              <SvgRadialGradient
                id="radialBg"
                gradientUnits="userSpaceOnUse"
                cx={collageWidth / 2}
                cy={collageHeight / 2}
                rx={collageWidth / 2}
                ry={collageHeight / 2}
                fx={collageWidth / 2}
                fy={collageHeight / 2}
              >
                {gradientColors.map((color, i) => (
                  <Stop
                    key={i}
                    offset={stopOffsets[i]}
                    stopColor={color}
                    stopOpacity="1"
                  />
                ))}
              </SvgRadialGradient>
            </Defs>
            <Rect
              x={0}
              y={0}
              width={collageWidth}
              height={collageHeight}
              fill="url(#radialBg)"
            />
          </Svg>
          {children}
        </View>
      );
    } else {
      // Use LinearGradient for multi-stop backgrounds.
      return (
        <View
          ref={ref}
          style={[
            styles.collageContainer,
            {
              width: collageWidth,
              height: collageHeight,
            },
          ]}
          {...(Platform.OS === "web" && {
            id: "collage-container",
            "data-html2canvas-ignore": "false",
            "data-testid": "collage-container",
          })}
        >
          <LinearGradient
            colors={gradientColors}
            start={getGradientStart(gradientDirection)}
            end={getGradientEnd(gradientDirection)}
            style={styles.gradientBackground}
          />
          {children}
        </View>
      );
    }
  },
);

const styles = StyleSheet.create({
  collageContainer: {
    backgroundColor: "transparent", // Changed from "#fff" to allow gradient to show
    borderRadius: 8,
    padding: 4, // Reduced from 8 to minimize container padding
    ...(Platform.OS === "web"
      ? { boxShadow: "0 2px 6px rgba(0, 0, 0, 0.10)" }
      : {
          shadowColor: "#000",
          shadowOffset: { width: 0, height: 2 },
          shadowOpacity: 0.1,
          shadowRadius: 4,
          elevation: 4,
        }),
    overflow: "hidden", // Added to ensure gradient fills container properly
  },
  backgroundImage: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: -1,
  },
  gradientBackground: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: -1,
  },
});

// Memoize component to prevent unnecessary re-renders
export default React.memo(CollageContainer);
