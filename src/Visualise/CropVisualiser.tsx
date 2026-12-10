import React from "react";
import { StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useRoute, RouteProp } from "@react-navigation/native";
import { useTheme } from "../context/ThemeContext";
import { lightColours } from "../styles/colours";
import { RootStackParamList, Book } from "../types/types";
import { GestureDetector, Gesture } from "react-native-gesture-handler";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  runOnJS,
} from "react-native-reanimated";
import Bookshelf from "./Bookshelf";

type CropVisualiserRouteProp = RouteProp<RootStackParamList, "Visualise">;

const CropVisualiser = () => {
  const route = useRoute<CropVisualiserRouteProp>();
  const { colours } = useTheme();
  const themedStyles = styles(colours);
  const { width, height } = useWindowDimensions();

  const { crop } = route.params;

  // Zoom and pan state using Reanimated shared values
  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const savedTranslateX = useSharedValue(0);
  const savedTranslateY = useSharedValue(0);

  // Pinch gesture for zoom
  const pinchGesture = Gesture.Pinch()
    .onUpdate((event) => {
      scale.value = Math.max(0.5, Math.min(savedScale.value * event.scale, 3));
    })
    .onEnd(() => {
      savedScale.value = scale.value;
    });

  // Pan gesture for moving around when zoomed
  const panGesture = Gesture.Pan()
    .onUpdate((event) => {
      translateX.value = savedTranslateX.value + event.translationX;
      translateY.value = savedTranslateY.value + event.translationY;
    })
    .onEnd(() => {
      savedTranslateX.value = translateX.value;
      savedTranslateY.value = translateY.value;
    });

  // Combine gestures - simultaneous allows both zoom and pan
  const composedGesture = Gesture.Simultaneous(pinchGesture, panGesture);

  // Animated style for the bookshelf container
  const animatedStyle = useAnimatedStyle(() => {
    return {
      transform: [
        { translateX: translateX.value },
        { translateY: translateY.value },
        { scale: scale.value },
      ],
    };
  });

  const renderEmptyComponent = () => (
    <View style={themedStyles.emptyContainer}>
      <Text style={themedStyles.emptyText}>No books in this crop</Text>
      <Text style={themedStyles.emptySubtext}>
        Add books to see them on the shelf
      </Text>
    </View>
  );

  return (
    <View style={themedStyles.container}>
      <View style={themedStyles.header}>
        <Text style={themedStyles.cropName}>{crop.name}</Text>
        <View style={themedStyles.headerRow}>
          <Text style={themedStyles.bookCount}>
            {crop.books.length} {crop.books.length === 1 ? "book" : "books"}
          </Text>
        </View>
      </View>

      {crop.books.length === 0 ? (
        renderEmptyComponent()
      ) : (
        <GestureDetector gesture={composedGesture}>
          <Animated.ScrollView
            style={themedStyles.scrollView}
            contentContainerStyle={themedStyles.scrollContent}
            showsVerticalScrollIndicator={true}
            showsHorizontalScrollIndicator={false}
          >
            <Animated.View style={animatedStyle}>
              <Bookshelf
                books={crop.books}
                colours={colours}
                containerWidth={width - 16}
                containerHeight={height}
              />
            </Animated.View>
          </Animated.ScrollView>
        </GestureDetector>
      )}
    </View>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colours.background,
    },
    header: {
      backgroundColor: colours.panelBackground,
      padding: 16,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
    },
    cropName: {
      fontSize: 24,
      fontWeight: "bold",
      color: colours.text,
      marginBottom: 4,
    },
    headerRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
    },
    bookCount: {
      fontSize: 14,
      color: colours.idleText,
    },
    scrollView: {
      flex: 1,
    },
    scrollContent: {
      padding: 8,
    },
    emptyContainer: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      paddingVertical: 60,
    },
    emptyText: {
      fontSize: 16,
      fontWeight: "600",
      color: colours.text,
      marginBottom: 8,
    },
    emptySubtext: {
      fontSize: 14,
      color: colours.idleText,
    },
  });

export default CropVisualiser;
