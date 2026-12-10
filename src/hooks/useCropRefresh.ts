import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Platform } from "react-native";
import { useCrop } from "../context/crop/CropContext";
import { useGarden } from "../context/garden/GardenContext";
import { useTheme } from "../context/ThemeContext";
import {
  EmptyRefreshError,
  describeRefreshChange,
} from "../api/cultivationRefresh";
import type { CropRefreshResult } from "../types/types";

const REFRESH_NOTICE_DURATION_MS = 3000;

const notify = (title: string, message: string) => {
  if (Platform.OS === "web") {
    window.alert(`${title}\n\n${message}`);
  } else {
    Alert.alert(title, message);
  }
};

const confirmDestructive = (
  title: string,
  message: string,
  confirmLabel: string,
): Promise<boolean> => {
  if (Platform.OS === "web") {
    return Promise.resolve(window.confirm(`${title}\n\n${message}`));
  }
  return new Promise((resolve) => {
    Alert.alert(
      title,
      message,
      [
        { text: "Cancel", style: "cancel", onPress: () => resolve(false) },
        { text: confirmLabel, style: "destructive", onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
};

/**
 * Refresh a crop from its saved cultivation criteria. Whether user edits are
 * reset is controlled by the "Reset changes on refresh" setting, so no prompt
 * is shown. A short notice is exposed only when the book count changed;
 * refreshes with no changes are silent. Render it with RefreshToast.
 */
export function useCropRefresh() {
  const { refreshCrop, refreshingCropIds } = useCrop();
  const { activeGardenId } = useGarden();
  const { resetChangesOnRefresh } = useTheme();
  const [refreshNotice, setRefreshNotice] = useState<string | null>(null);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dismissRefreshNotice = useCallback(() => {
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = null;
    setRefreshNotice(null);
  }, []);

  useEffect(() => dismissRefreshNotice, [dismissRefreshNotice]);

  const refresh = useCallback(
    async (
      cropId: string,
      cropName?: string,
    ): Promise<CropRefreshResult | null> => {
      const title = cropName ? `Refresh "${cropName}"` : "Refresh crop";
      if (!activeGardenId) {
        notify(title, "No garden is selected.");
        return null;
      }

      const preserveUserEdits = !resetChangesOnRefresh;

      try {
        let result: CropRefreshResult;
        try {
          result = await refreshCrop(cropId, activeGardenId, {
            preserveUserEdits,
          });
        } catch (error) {
          if (!(error instanceof EmptyRefreshError)) throw error;
          const confirmed = await confirmDestructive(
            title,
            `${error.message} Continue?`,
            "Refresh anyway",
          );
          if (!confirmed) return null;
          result = await refreshCrop(cropId, activeGardenId, {
            allowEmpty: true,
            preserveUserEdits,
          });
        }

        const change = describeRefreshChange(result);
        if (change) {
          if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
          setRefreshNotice(change);
          noticeTimerRef.current = setTimeout(
            dismissRefreshNotice,
            REFRESH_NOTICE_DURATION_MS,
          );
        }
        return result;
      } catch (error) {
        notify(
          `${title} failed`,
          error instanceof Error ? error.message : String(error),
        );
        return null;
      }
    },
    [activeGardenId, dismissRefreshNotice, refreshCrop, resetChangesOnRefresh],
  );

  const isRefreshing = useCallback(
    (cropId: string) => refreshingCropIds.includes(cropId),
    [refreshingCropIds],
  );

  return { refresh, isRefreshing, refreshNotice, dismissRefreshNotice };
}
