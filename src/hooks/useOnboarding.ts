import { useState, useEffect, useCallback } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

const ONBOARDING_KEY_PREFIX = "onboarding_v1_";

interface UseOnboardingResult {
  showTooltip: boolean;
  markSeen: () => void;
}

/**
 * Hook to manage per-screen onboarding tooltip display.
 *
 * The tooltip is shown once per key (e.g. "cultivate", "harvest", "garden",
 * "analysis"). After the user dismisses it, the seen state is persisted to
 * AsyncStorage and the tooltip will never appear again.
 *
 * @param key - Unique identifier for the onboarding step (e.g. "cultivate")
 */
export function useOnboarding(key: string): UseOnboardingResult {
  const [showTooltip, setShowTooltip] = useState(false);

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(`${ONBOARDING_KEY_PREFIX}${key}`)
      .then((value) => {
        if (!cancelled && value === null) {
          setShowTooltip(true);
        }
      })
      .catch(() => {
        // If storage read fails, don't show tooltip — fail silently
      });
    return () => {
      cancelled = true;
    };
  }, [key]);

  const markSeen = useCallback(() => {
    setShowTooltip(false);
    AsyncStorage.setItem(`${ONBOARDING_KEY_PREFIX}${key}`, "true").catch(
      () => {
        // If storage write fails, tooltip will reappear next session — acceptable
      },
    );
  }, [key]);

  return { showTooltip, markSeen };
}

/**
 * Reset all onboarding state (for testing / settings reset).
 */
export async function resetAllOnboarding(): Promise<void> {
  const keys = await AsyncStorage.getAllKeys();
  const onboardingKeys = keys.filter((k) =>
    k.startsWith(ONBOARDING_KEY_PREFIX),
  );
  if (onboardingKeys.length > 0) {
    await AsyncStorage.multiRemove(onboardingKeys);
  }
}
