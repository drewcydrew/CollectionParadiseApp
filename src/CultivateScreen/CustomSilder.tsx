import React, { useState, useMemo, useRef } from "react";
import { View, Text, StyleSheet, PanResponder } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import SliderBackground from "./SliderBackground";
import { getSliderProfile } from "./sliderLayout";
import { useTheme } from "../context/ThemeContext";
import { lightColours } from "../styles/colours";
import {
  RangeSliderProps,
  buildCdfData,
  getPercentileSnapValues,
  getCdfPercentage,
  snapValueFromPosition,
  getRangeResultsCount,
  formatDistributionData,
  getYAxisMax,
  sharedSliderStyleDefs,
} from "./CustomSliderShared";

export const RangeSlider: React.FC<RangeSliderProps> = ({
  label,
  value,
  onValueChange,
  min,
  max,
  step,
  unit,
  formatValue,
  narrativeMode = false,
  showBackground = false,
  distributionData = [],
  maxValue,
  onMaxValueChange,
  showMaxSlider = false,
  onScrollDisable,
  onScrollEnable,
  selectedBarColour,
  highlightMinValue,
  highlightColour,
  allowanceMinValue,
  allowanceColour,
  allowanceLabel,
  hideLabel = false,
  showPercentageMarkers = true,
  snapToPercentages = true,
  percentageSnapThreshold = 3,
  compact = false,
}) => {
  const { colours, showPercentageIndicators } = useTheme();
  const themedStyles = styles(colours);
  const profile = getSliderProfile(compact);

  const formatNum = formatValue ?? ((v: number) => String(v));
  const unitSuffix = formatValue ? "" : ` ${unit}`;

  const effectiveShowPercentageMarkers =
    showPercentageMarkers && showPercentageIndicators;
  const effectiveSnapToPercentages =
    snapToPercentages && !showPercentageIndicators;

  const [currentValue, setCurrentValue] = useState(Number(value));
  const [currentMaxValue, setCurrentMaxValue] = useState(
    maxValue ? Number(maxValue) : max,
  );
  const [isMinSliding, setIsMinSliding] = useState(false);
  const [isMaxSliding, setIsMaxSliding] = useState(false);
  const [sliderWidth, setSliderWidth] = useState(300);

  const sliderTrackRef = useRef<View>(null);
  const trackLayoutRef = useRef({ x: 0, y: 0, width: 0 });
  const currentValueRef = useRef(currentValue);
  const currentMaxValueRef = useRef(currentMaxValue);

  React.useEffect(() => {
    const newValue = Number(value);
    if (!isMinSliding && newValue !== currentValue) setCurrentValue(newValue);
  }, [value, isMinSliding]);

  React.useEffect(() => {
    const newMaxValue = maxValue ? Number(maxValue) : max;
    if (!isMaxSliding && newMaxValue !== currentMaxValue)
      setCurrentMaxValue(newMaxValue);
  }, [maxValue, max, isMaxSliding]);

  React.useEffect(() => {
    currentValueRef.current = currentValue;
  }, [currentValue]);

  React.useEffect(() => {
    currentMaxValueRef.current = currentMaxValue;
  }, [currentMaxValue]);

  const getPositionFromValue = (val: number) =>
    ((val - min) / (max - min)) * 100;

  const cdfData = useMemo(
    () =>
      effectiveShowPercentageMarkers
        ? buildCdfData(distributionData, min, max)
        : { sorted: [] as [number, number][], total: 0 },
    [distributionData, min, max, effectiveShowPercentageMarkers],
  );

  const percentileSnapValues = useMemo(
    () => (effectiveSnapToPercentages ? getPercentileSnapValues(cdfData) : []),
    [cdfData, effectiveSnapToPercentages],
  );

  const cdfPct = (val: number) => getCdfPercentage(val, cdfData, min, max);

  const valueFromPosition = (position: number) =>
    snapValueFromPosition(
      position,
      min,
      max,
      step,
      effectiveSnapToPercentages,
      percentageSnapThreshold,
      percentileSnapValues,
    );

  const minPanResponder = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: () => {
      setIsMinSliding(true);
      onScrollDisable?.();
    },
    onPanResponderMove: (evt) => {
      const relativeX = evt.nativeEvent.pageX - trackLayoutRef.current.x;
      const newPos = (relativeX / trackLayoutRef.current.width) * 100;
      const newValue = valueFromPosition(newPos);
      if (newValue <= currentMaxValue && newValue >= min && newValue <= max) {
        setCurrentValue(newValue);
      }
    },
    onPanResponderRelease: () => {
      setIsMinSliding(false);
      onValueChange(currentValue.toString());
      onScrollEnable?.();
    },
    onPanResponderTerminate: () => {
      setIsMinSliding(false);
      onValueChange(currentValue.toString());
      onScrollEnable?.();
    },
  });

  const maxPanResponder = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: () => {
      setIsMaxSliding(true);
      onScrollDisable?.();
    },
    onPanResponderMove: (evt) => {
      const relativeX = evt.nativeEvent.pageX - trackLayoutRef.current.x;
      const newPos = (relativeX / trackLayoutRef.current.width) * 100;
      const newValue = valueFromPosition(newPos);
      if (newValue >= currentValue && newValue >= min && newValue <= max) {
        setCurrentMaxValue(newValue);
      }
    },
    onPanResponderRelease: () => {
      setIsMaxSliding(false);
      onMaxValueChange?.(currentMaxValue.toString());
      onScrollEnable?.();
    },
    onPanResponderTerminate: () => {
      setIsMaxSliding(false);
      onMaxValueChange?.(currentMaxValue.toString());
      onScrollEnable?.();
    },
  });

  const minPosition = getPositionFromValue(currentValue);
  const maxPosition = getPositionFromValue(currentMaxValue);

  const getBubblePosition = (sliderPosition: number): number => {
    const clampedPosition = Math.max(5, Math.min(95, sliderPosition));
    const effectiveWidth = sliderWidth - 40;
    return (clampedPosition / 100) * effectiveWidth;
  };

  const resultsCount = useMemo(
    () =>
      getRangeResultsCount(
        currentValue,
        showMaxSlider ? currentMaxValue : max,
        distributionData,
        min,
        max,
      ),
    [currentValue, currentMaxValue, showMaxSlider, distributionData, min, max],
  );

  const yAxisMax = useMemo(
    () => getYAxisMax(distributionData),
    [distributionData],
  );

  return (
    <SafeAreaView style={[themedStyles.inputGroup, compact && { marginBottom: profile.groupMarginBottom }]}>
      {!hideLabel && (
        <Text style={themedStyles.inputLabel}>
          {narrativeMode ? "• " : ""}
          {label}
        </Text>
      )}

      <View
        style={[
          themedStyles.sliderContainer,
          compact && { marginTop: profile.containerMarginTop, height: profile.height },
        ]}
      >
        {showBackground && yAxisMax !== null && (
          <View style={[themedStyles.yAxisLabels, compact && { height: profile.height }]}>
            <Text style={themedStyles.yAxisLabel} numberOfLines={1}>
              {yAxisMax}
            </Text>
          </View>
        )}

        {showBackground && (
          <View style={[themedStyles.backgroundContainer, compact && { height: profile.height }]}>
            <SliderBackground
              dataPoints={formatDistributionData(distributionData)}
              minValue={min}
              maxValue={max}
              selectedMinValue={currentValue}
              selectedMaxValue={showMaxSlider ? currentMaxValue : max}
              selectedBarColour={selectedBarColour}
              highlightMinValue={highlightMinValue}
              highlightColour={highlightColour}
              allowanceMinValue={allowanceMinValue}
              allowanceColour={allowanceColour}
              allowanceLabel={allowanceLabel}
              showPercentageMarkers={effectiveShowPercentageMarkers}
              compact={compact}
            />
          </View>
        )}

        <View style={[themedStyles.sliderWrapper, compact && { top: profile.trackTop }]}>
          <View
            ref={sliderTrackRef}
            style={themedStyles.sliderTrack}
            onLayout={() => {
              sliderTrackRef.current?.measureInWindow((pageX, pageY, width) => {
                setSliderWidth(width);
                trackLayoutRef.current = { x: pageX, y: pageY, width };
              });
            }}
          >
            <View style={themedStyles.trackBackground} />

            <View
              style={[
                themedStyles.activeTrack,
                {
                  left: `${minPosition}%`,
                  width: `${showMaxSlider ? maxPosition - minPosition : 100 - minPosition}%`,
                  backgroundColor: selectedBarColour ?? colours.primary,
                },
              ]}
            />

            <View
              style={[
                themedStyles.thumbTouchArea,
                {
                  left: `${minPosition}%`,
                  transform: [{ translateX: -20 }],
                },
              ]}
              {...minPanResponder.panHandlers}
            >
              <View
                style={[
                  themedStyles.thumb,
                  themedStyles.minThumb,
                  { backgroundColor: selectedBarColour ?? colours.primary },
                ]}
              />
            </View>

            {showMaxSlider && (
              <View
                style={[
                  themedStyles.thumbTouchArea,
                  {
                    left: `${maxPosition}%`,
                    transform: [{ translateX: -20 }],
                  },
                ]}
                {...maxPanResponder.panHandlers}
              >
                <View
                  style={[
                    themedStyles.thumb,
                    themedStyles.maxThumb,
                    { backgroundColor: selectedBarColour ?? colours.primary },
                  ]}
                />
              </View>
            )}
          </View>
        </View>

        {isMinSliding && (
          <View
            style={[
              themedStyles.magnifyBubble,
              { left: getBubblePosition(minPosition) + 40 },
              compact && { bottom: profile.bubbleBottom },
              { pointerEvents: "none" },
            ]}
          >
            <Text style={themedStyles.magnifyText}>
              {showMaxSlider
                ? `${formatNum(currentValue)} - ${formatNum(currentMaxValue)}${unitSuffix}`
                : `${formatNum(currentValue)}+${unitSuffix}`}
            </Text>
            {effectiveShowPercentageMarkers && (
              <Text style={themedStyles.magnifySubText}>
                {showMaxSlider
                  ? `${cdfPct(currentMaxValue) - cdfPct(currentValue)}% selected`
                  : `${100 - cdfPct(currentValue)}% selected`}
              </Text>
            )}
            <Text style={themedStyles.magnifyCountText}>
              {resultsCount} items
            </Text>
          </View>
        )}

        {isMaxSliding && showMaxSlider && (
          <View
            style={[
              themedStyles.magnifyBubble,
              themedStyles.maxMagnifyBubble,
              { left: getBubblePosition(maxPosition) + 40 },
              compact && { bottom: profile.maxBubbleBottom },
              { pointerEvents: "none" },
            ]}
          >
            <Text style={themedStyles.magnifyText}>
              {`${formatNum(currentValue)} - ${formatNum(currentMaxValue)}${unitSuffix}`}
            </Text>
            {effectiveShowPercentageMarkers && (
              <Text style={themedStyles.magnifySubText}>
                {`${cdfPct(currentMaxValue) - cdfPct(currentValue)}% selected`}
              </Text>
            )}
            <Text style={themedStyles.magnifyCountText}>
              {resultsCount} items
            </Text>
          </View>
        )}
      </View>

      {profile.showLabels && (
        <View style={themedStyles.sliderLabels}>
          <Text style={themedStyles.sliderLabel}>
            {`${formatNum(min)}${unitSuffix}`}
          </Text>
          <Text style={themedStyles.sliderLabel}>
            {`${formatNum(max)}${unitSuffix}`}
          </Text>
        </View>
      )}
    </SafeAreaView>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    ...sharedSliderStyleDefs(colours),
    sliderWrapper: {
      position: "absolute",
      top: 62,
      left: 40,
      right: 0,
      height: 40,
      zIndex: 2,
      justifyContent: "center",
    },
    thumbTouchArea: {
      position: "absolute",
      width: 40,
      height: 40,
      top: 0,
      justifyContent: "center",
      alignItems: "center",
      zIndex: 3,
    },
  });
