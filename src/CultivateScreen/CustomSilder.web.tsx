/**
 * CustomSilder.web.tsx  — Web variant of RangeSlider
 *
 * Picked up automatically by Metro / webpack in place of CustomSilder.tsx
 * when bundling for web. All consumer imports stay unchanged.
 *
 * Web-specific improvements over the native variant:
 *  • Tooltips appear on thumb hover (no pressing required).
 *  • Ghost cursor: hovering the track (without dragging) shows a thin
 *    vertical preview line + value label at the pointer position.
 *  • Thumb has a subtle scale-up on hover for extra affordance.
 *  • All drag handling uses document-level pointer listeners (mouse + touch
 *    + pen) for reliable capture outside the element bounds. Hover effects
 *    (tooltips, ghost cursor) respond to mouse pointers only.
 *  • Thumbs and the range overlay set `touch-action: none` so mobile
 *    browsers hand the drag to us instead of scrolling the page.
 *  • No PanResponder — not available / not needed on web.
 *  • onScrollDisable / onScrollEnable are accepted for API parity but
 *    are no-ops (touch-action on the handles stops scroll conflicts).
 */

import React, { useState, useMemo, useRef, useCallback } from "react";
import { View, Text, StyleSheet } from "react-native";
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

// react-native's ViewProps typing does not include DOM pointer handlers.
// This web-only file intentionally uses those handlers for richer hover/drag UX.
const WebMouseView: any = View;

/** True for a real mouse pointer; touch and pen never trigger hover effects. */
const isMousePointer = (e: any) =>
  (e?.nativeEvent?.pointerType ?? e?.pointerType) === "mouse";

/** False for secondary touches (second finger etc.), which must not start a drag. */
const isPrimaryPointer = (e: any) =>
  (e?.nativeEvent?.isPrimary ?? e?.isPrimary) !== false;

export const RangeSlider: React.FC<RangeSliderProps> = ({
  label,
  value,
  onValueChange,
  onLiveValueChange,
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
  // onScrollDisable / onScrollEnable: no-ops on web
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

  // ── Value state ─────────────────────────────────────────────────────────────
  const [currentValue, setCurrentValue] = useState(Number(value));
  const [currentMaxValue, setCurrentMaxValue] = useState(
    maxValue ? Number(maxValue) : max,
  );
  const [isMinSliding, setIsMinSliding] = useState(false);
  const [isMaxSliding, setIsMaxSliding] = useState(false);
  const [isRangeDragging, setIsRangeDragging] = useState(false);
  const [sliderWidth, setSliderWidth] = useState(300);

  // ── Hover / ghost state ─────────────────────────────────────────────────────
  const [isMinHovered, setIsMinHovered] = useState(false);
  const [isMaxHovered, setIsMaxHovered] = useState(false);
  const [isRangeHovered, setIsRangeHovered] = useState(false);
  /** 0–100 position of the ghost cursor preview line, null when hidden. */
  const [ghostPosition, setGhostPosition] = useState<number | null>(null);

  // ── Refs ────────────────────────────────────────────────────────────────────
  const sliderTrackRef = useRef<View>(null);
  const currentValueRef = useRef(currentValue);
  const currentMaxValueRef = useRef(currentMaxValue);

  // ── Sync props → state ──────────────────────────────────────────────────────
  React.useEffect(() => {
    const newValue = Number(value);
    if (!isMinSliding && !isRangeDragging && newValue !== currentValue)
      setCurrentValue(newValue);
  }, [value, isMinSliding, isRangeDragging]);

  React.useEffect(() => {
    const newMaxValue = maxValue ? Number(maxValue) : max;
    if (!isMaxSliding && !isRangeDragging && newMaxValue !== currentMaxValue)
      setCurrentMaxValue(newMaxValue);
  }, [maxValue, max, isMaxSliding, isRangeDragging]);

  React.useEffect(() => {
    currentValueRef.current = currentValue;
  }, [currentValue]);

  React.useEffect(() => {
    currentMaxValueRef.current = currentMaxValue;
  }, [currentMaxValue]);

  // ── Helpers ─────────────────────────────────────────────────────────────────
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

  const valueFromPosition = useCallback(
    (position: number) =>
      snapValueFromPosition(
        position,
        min,
        max,
        step,
        effectiveSnapToPercentages,
        percentageSnapThreshold,
        percentileSnapValues,
      ),
    [
      min,
      max,
      step,
      effectiveSnapToPercentages,
      percentageSnapThreshold,
      percentileSnapValues,
    ],
  );

  const minPosition = getPositionFromValue(currentValue);
  const maxPosition = getPositionFromValue(currentMaxValue);

  /** Pixel offset from the left edge of sliderContainer for tooltips. */
  const getBubbleLeft = (sliderPosition: number): number => {
    const clamped = Math.max(5, Math.min(95, sliderPosition));
    return 40 + (clamped / 100) * (sliderWidth - 40);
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

  /** Value that would be set if the user clicked at ghostPosition. */
  const ghostValue =
    ghostPosition !== null ? valueFromPosition(ghostPosition) : null;

  // ── Drag handlers ──────────────────────────────────────────────────────────
  const onMinPointerDown = (e: any) => {
    if (!isPrimaryPointer(e)) return;
    e.preventDefault();
    const trackEl = sliderTrackRef.current as any;
    if (!trackEl) return;
    const trackRect = trackEl.getBoundingClientRect();

    setIsMinSliding(true);
    setGhostPosition(null);
    (document.body as any).style.userSelect = "none";

    const onPointerMove = (moveEvt: PointerEvent) => {
      const relX = moveEvt.clientX - trackRect.left;
      const newPos = (relX / trackRect.width) * 100;
      const newValue = valueFromPosition(newPos);
      if (
        newValue <= currentMaxValueRef.current &&
        newValue >= min &&
        newValue <= max
      ) {
        setCurrentValue(newValue);
        onLiveValueChange?.(newValue.toString());
      }
    };

    const onPointerUp = () => {
      document.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("pointerup", onPointerUp);
      document.removeEventListener("pointercancel", onPointerUp);
      (document.body as any).style.userSelect = "";
      setIsMinSliding(false);
      onValueChange(currentValueRef.current.toString());
    };

    document.addEventListener("pointermove", onPointerMove);
    document.addEventListener("pointerup", onPointerUp);
    document.addEventListener("pointercancel", onPointerUp);
  };

  const onMaxPointerDown = (e: any) => {
    if (!isPrimaryPointer(e)) return;
    e.preventDefault();
    const trackEl = sliderTrackRef.current as any;
    if (!trackEl) return;
    const trackRect = trackEl.getBoundingClientRect();

    setIsMaxSliding(true);
    setGhostPosition(null);
    (document.body as any).style.userSelect = "none";

    const onPointerMove = (moveEvt: PointerEvent) => {
      const relX = moveEvt.clientX - trackRect.left;
      const newPos = (relX / trackRect.width) * 100;
      const newValue = valueFromPosition(newPos);
      if (
        newValue >= currentValueRef.current &&
        newValue >= min &&
        newValue <= max
      ) {
        setCurrentMaxValue(newValue);
      }
    };

    const onPointerUp = () => {
      document.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("pointerup", onPointerUp);
      document.removeEventListener("pointercancel", onPointerUp);
      (document.body as any).style.userSelect = "";
      setIsMaxSliding(false);
      onMaxValueChange?.(currentMaxValueRef.current.toString());
    };

    document.addEventListener("pointermove", onPointerMove);
    document.addEventListener("pointerup", onPointerUp);
    document.addEventListener("pointercancel", onPointerUp);
  };

  // ── Range drag (grab center, move both thumbs) ────────────────────────────
  const onRangePointerDown = (e: any) => {
    if (!showMaxSlider) return;
    if (!isPrimaryPointer(e)) return;
    e.preventDefault();
    e.stopPropagation();
    const trackEl = sliderTrackRef.current as any;
    if (!trackEl) return;
    const trackRect = trackEl.getBoundingClientRect();
    const startX = e.clientX;
    const startMin = currentValueRef.current;
    const startMax = currentMaxValueRef.current;
    const rangeWidth = startMax - startMin;

    setIsRangeDragging(true);
    setGhostPosition(null);
    (document.body as any).style.userSelect = "none";
    (document.body as any).style.cursor = "grabbing";

    const onPointerMove = (moveEvt: PointerEvent) => {
      const deltaX = moveEvt.clientX - startX;
      const deltaPct = (deltaX / trackRect.width) * 100;
      const deltaValue = (deltaPct / 100) * (max - min);
      let newMin = startMin + deltaValue;
      let newMax = startMax + deltaValue;
      if (newMin < min) {
        newMin = min;
        newMax = min + rangeWidth;
      }
      if (newMax > max) {
        newMax = max;
        newMin = max - rangeWidth;
      }
      newMin = Math.round(newMin / step) * step;
      newMax = Math.round(newMax / step) * step;
      setCurrentValue(newMin);
      setCurrentMaxValue(newMax);
      currentValueRef.current = newMin;
      currentMaxValueRef.current = newMax;
    };

    const onPointerUp = () => {
      document.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("pointerup", onPointerUp);
      document.removeEventListener("pointercancel", onPointerUp);
      (document.body as any).style.userSelect = "";
      (document.body as any).style.cursor = "";
      setIsRangeDragging(false);
      onValueChange(currentValueRef.current.toString());
      onMaxValueChange?.(currentMaxValueRef.current.toString());
    };

    document.addEventListener("pointermove", onPointerMove);
    document.addEventListener("pointerup", onPointerUp);
    document.addEventListener("pointercancel", onPointerUp);
  };

  // ── Ghost cursor (track hover, mouse only) ────────────────────────────────
  const onTrackPointerMove = (e: any) => {
    if (!isMousePointer(e)) return;
    if (isMinSliding || isMaxSliding || isRangeDragging) return;
    const trackEl = sliderTrackRef.current as any;
    if (!trackEl) return;
    const rect = trackEl.getBoundingClientRect();
    const relX = e.nativeEvent?.clientX ?? e.clientX;
    setGhostPosition(
      Math.max(0, Math.min(100, ((relX - rect.left) / rect.width) * 100)),
    );
  };

  const onTrackPointerLeave = () => {
    if (!isMinSliding && !isMaxSliding) setGhostPosition(null);
  };

  // ── Tooltip visibility ─────────────────────────────────────────────────────
  const showMinTooltip =
    isMinSliding ||
    isRangeDragging ||
    (isMinHovered && !isMaxSliding && !isRangeDragging);
  const showMaxTooltip =
    showMaxSlider &&
    !isRangeDragging &&
    (isMaxSliding || (isMaxHovered && !isMinSliding));

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <View style={[themedStyles.inputGroup, compact && { marginBottom: profile.groupMarginBottom }]}>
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

        {/* Track wrapper — cursor + ghost events */}
        <WebMouseView
          style={[
            themedStyles.sliderWrapper,
            compact && { top: profile.trackTop },
            { cursor: "ew-resize" } as any,
          ]}
          onPointerMove={onTrackPointerMove}
          onPointerLeave={onTrackPointerLeave}
        >
          <View
            ref={sliderTrackRef}
            style={themedStyles.sliderTrack}
            onLayout={(e) => setSliderWidth(e.nativeEvent.layout.width)}
          >
            <View style={themedStyles.trackBackground} />

            {/* Active selection fill */}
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

            {/* Range drag overlay — sits above active track, below thumbs (zIndex 2) */}
            {showMaxSlider && (
              <WebMouseView
                style={[
                  themedStyles.activeTrack,
                  {
                    left: `${minPosition}%`,
                    width: `${maxPosition - minPosition}%`,
                    backgroundColor: "transparent",
                    zIndex: 2,
                    // Expand hit area vertically to match thumb touch area height
                    height: 40,
                    top: 0,
                    cursor: isRangeDragging
                      ? "grabbing"
                      : isRangeHovered
                        ? "grab"
                        : "ew-resize",
                    touchAction: "none",
                  } as any,
                ]}
                onPointerDown={onRangePointerDown}
                onPointerEnter={(e: any) => {
                  if (isMousePointer(e)) setIsRangeHovered(true);
                }}
                onPointerLeave={() => setIsRangeHovered(false)}
              />
            )}

            {/* Ghost cursor — shows on hover, hidden during drag */}
            {ghostPosition !== null &&
              ghostValue !== null &&
              !isMinSliding &&
              !isMaxSliding &&
              !isRangeDragging && (
                <View
                  style={[
                    themedStyles.ghostCursorLine,
                    { left: `${ghostPosition}%` } as any,
                    compact && { top: -profile.trackTop },
                    { pointerEvents: "none" },
                  ]}
                >
                  <View
                    style={[
                      themedStyles.ghostLine,
                      { backgroundColor: colours.border },
                    ]}
                  />
                  <View
                    style={[
                      themedStyles.ghostValueBubble,
                      {
                        backgroundColor: colours.panelBackground,
                        borderColor: colours.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        themedStyles.ghostValueText,
                        { color: colours.idleText },
                      ]}
                    >
                      {`${formatNum(ghostValue)}${unitSuffix}`}
                    </Text>
                  </View>
                </View>
              )}

            {/* Min thumb */}
            <WebMouseView
              style={[
                themedStyles.thumbTouchArea,
                {
                  left: `${minPosition}%`,
                  transform: [{ translateX: -28 }],
                  cursor: isMinSliding ? "grabbing" : "grab",
                  touchAction: "none",
                } as any,
              ]}
              onPointerDown={onMinPointerDown}
              onPointerEnter={(e: any) => {
                if (isMousePointer(e)) setIsMinHovered(true);
              }}
              onPointerLeave={() => setIsMinHovered(false)}
            >
              <View
                style={[
                  themedStyles.thumb,
                  themedStyles.minThumb,
                  { backgroundColor: selectedBarColour ?? colours.primary },
                  isMinHovered && themedStyles.thumbHovered,
                ]}
              />
            </WebMouseView>

            {/* Max thumb */}
            {showMaxSlider && (
              <WebMouseView
                style={[
                  themedStyles.thumbTouchArea,
                  {
                    left: `${maxPosition}%`,
                    transform: [{ translateX: -28 }],
                    cursor: isMaxSliding ? "grabbing" : "grab",
                    touchAction: "none",
                  } as any,
                ]}
                onPointerDown={onMaxPointerDown}
                onPointerEnter={(e: any) => {
                  if (isMousePointer(e)) setIsMaxHovered(true);
                }}
                onPointerLeave={() => setIsMaxHovered(false)}
              >
                <View
                  style={[
                    themedStyles.thumb,
                    themedStyles.maxThumb,
                    { backgroundColor: selectedBarColour ?? colours.primary },
                    isMaxHovered && themedStyles.thumbHovered,
                  ]}
                />
              </WebMouseView>
            )}
          </View>
        </WebMouseView>

        {/* Min tooltip — hover or drag */}
        {showMinTooltip && (
          <View
            style={[
              themedStyles.magnifyBubble,
              {
                left: isRangeDragging
                  ? getBubbleLeft((minPosition + maxPosition) / 2)
                  : getBubbleLeft(minPosition),
              },
              compact && { bottom: profile.bubbleBottom },
              { pointerEvents: "none" },
            ]}
          >
            <Text style={themedStyles.magnifyText}>
              {showMaxSlider
                ? `${formatNum(currentValue)} – ${formatNum(currentMaxValue)}${unitSuffix}`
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

        {/* Max tooltip — hover or drag */}
        {showMaxTooltip && (
          <View
            style={[
              themedStyles.magnifyBubble,
              themedStyles.maxMagnifyBubble,
              { left: getBubbleLeft(maxPosition) },
              compact && { bottom: profile.maxBubbleBottom },
              { pointerEvents: "none" },
            ]}
          >
            <Text style={themedStyles.magnifyText}>
              {`${formatNum(currentValue)} – ${formatNum(currentMaxValue)}${unitSuffix}`}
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
    </View>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    ...sharedSliderStyleDefs(colours),
    // Override shared native shadow styles on web to avoid RN Web deprecation warnings.
    thumb: {
      width: 20,
      height: 20,
      borderRadius: 10,
      backgroundColor: colours.primary,
      borderWidth: 2,
      borderColor: colours.background,
      alignSelf: "center",
    },
    magnifyBubble: {
      position: "absolute",
      bottom: 80,
      backgroundColor: colours.background,
      borderColor: colours.border,
      borderWidth: 2,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 16,
      zIndex: 4,
      minWidth: 120,
      maxWidth: 200,
    },
    // Web-specific layout overrides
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
      width: 56,
      height: 56,
      top: -8,
      justifyContent: "center",
      alignItems: "center",
      zIndex: 3,
    },
    // Thumb hover state — subtle scale
    thumbHovered: {
      transform: [{ scale: 1.2 }],
    },
    // Ghost cursor line rendered inside the track
    ghostCursorLine: {
      position: "absolute",
      top: -62, // extend upward into the chart area
      bottom: -20,
      width: 1,
      alignItems: "center",
      zIndex: 1,
      overflow: "visible",
    } as any,
    ghostLine: {
      width: 1,
      flex: 1,
      opacity: 0.35,
    },
    ghostValueBubble: {
      position: "absolute",
      top: 4,
      borderWidth: 1,
      borderRadius: 6,
      paddingHorizontal: 6,
      paddingVertical: 3,
      transform: [{ translateX: -20 }],
    },
    ghostValueText: {
      fontSize: 10,
      fontWeight: "600",
      whiteSpace: "nowrap",
    } as any,
  });
