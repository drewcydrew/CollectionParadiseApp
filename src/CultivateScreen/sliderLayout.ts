/** Vertical geometry of the distribution slider, in pixels. */
export type SliderProfile = {
  /** Height of the chart area. */
  height: number;
  /** Y of the bars' baseline. */
  baseline: number;
  /** Tallest bar. */
  barMax: number;
  /** Top of the thumb track wrapper. */
  trackTop: number;
  /** Top and height of the dashed allowance band. */
  bandTop: number;
  bandHeight: number;
  /** Gap between the chart bottom and the tick marks. */
  markerBottom: number;
  /** Bottom offsets of the value tooltips. */
  bubbleBottom: number;
  maxBubbleBottom: number;
  containerMarginTop: number;
  groupMarginBottom: number;
  /** The min/max caption row under the chart; the tick marks already show both ends. */
  showLabels: boolean;
};

/** The layout every other screen uses. */
export const FULL_SLIDER_PROFILE: SliderProfile = {
  height: 160,
  baseline: 80,
  barMax: 70,
  trackTop: 62,
  bandTop: 4,
  bandHeight: 77,
  markerBottom: 20,
  bubbleBottom: 80,
  maxBubbleBottom: 93,
  containerMarginTop: 10,
  groupMarginBottom: 16,
  showLabels: true,
};

/** A shorter chart for dense layouts such as the four-attribute editor. */
export const COMPACT_SLIDER_PROFILE: SliderProfile = {
  height: 84,
  baseline: 42,
  barMax: 36,
  trackTop: 24,
  bandTop: 3,
  bandHeight: 40,
  markerBottom: 6,
  bubbleBottom: 42,
  maxBubbleBottom: 55,
  containerMarginTop: 4,
  groupMarginBottom: 2,
  showLabels: false,
};

export const getSliderProfile = (compact?: boolean): SliderProfile =>
  compact ? COMPACT_SLIDER_PROFILE : FULL_SLIDER_PROFILE;
