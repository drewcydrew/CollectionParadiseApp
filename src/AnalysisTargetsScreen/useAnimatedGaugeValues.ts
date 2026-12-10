import { useCallback, useEffect, useRef, useState } from "react";
import {
  Easing,
  cancelAnimation,
  runOnJS,
  useAnimatedReaction,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

const ANIMATION_DURATION = 250;

const normalizeValues = (values: readonly number[]) =>
  values.map((value) => Number.isFinite(value) ? value : 0);

export const useAnimatedGaugeValues = (
  values: readonly number[],
  reducedMotion: boolean,
  enabled = true,
): number[] => {
  const normalizedValues = normalizeValues(values);
  const valuesKey = normalizedValues.join("|");
  const targetValuesRef = useRef(normalizedValues);
  targetValuesRef.current = normalizedValues;
  const currentValuesRef = useRef(normalizedValues);
  const hasInitializedRef = useRef(false);
  const previouslyEnabledRef = useRef(enabled);
  const [displayValues, setDisplayValues] = useState(normalizedValues);
  const progress = useSharedValue(1);
  const fromValues = useSharedValue(normalizedValues);
  const targetValues = useSharedValue(normalizedValues);
  const updateDisplayValues = useCallback((nextValues: number[]) => {
    currentValuesRef.current = nextValues;
    setDisplayValues(nextValues);
  }, []);

  useAnimatedReaction(
    () => progress.value,
    (progressValue) => {
      const start = fromValues.value;
      const target = targetValues.value;
      const nextValues = target.map((value, index) =>
        start[index] + (value - start[index]) * progressValue,
      );
      runOnJS(updateDisplayValues)(nextValues);
    },
  );

  useEffect(() => {
    const nextValues = [...targetValuesRef.current];
    if (!hasInitializedRef.current) {
      hasInitializedRef.current = true;
      previouslyEnabledRef.current = enabled;
      currentValuesRef.current = nextValues;
      setDisplayValues(nextValues);
      return;
    }

    const shouldAnimate = enabled && previouslyEnabledRef.current && !reducedMotion &&
      currentValuesRef.current.some((value, index) => value !== nextValues[index]);
    previouslyEnabledRef.current = enabled;
    if (!shouldAnimate) {
      cancelAnimation(progress);
      fromValues.value = nextValues;
      targetValues.value = nextValues;
      progress.value = 1;
      currentValuesRef.current = nextValues;
      setDisplayValues(nextValues);
      return;
    }

    fromValues.value = [...currentValuesRef.current];
    targetValues.value = nextValues;
    progress.value = 0;
    progress.value = withTiming(1, {
      duration: ANIMATION_DURATION,
      easing: Easing.out(Easing.cubic),
    });

    return () => cancelAnimation(progress);
  }, [enabled, fromValues, progress, reducedMotion, targetValues, updateDisplayValues, valuesKey]);

  return displayValues;
};
