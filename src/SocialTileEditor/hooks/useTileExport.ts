import { RefObject, useCallback, useState } from "react";
import { Alert, Platform, View } from "react-native";
import { captureRef } from "react-native-view-shot";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { useSocialTile } from "../../SocialTileScreen/context/SocialTileContext";
import { SocialTileTemplateSettings } from "../../SocialTileScreen/utils/textTileUtils";
import { useCrop } from "../../context/crop/CropContext";
import { useGarden } from "../../context/garden/GardenContext";
import { uploadCropImageToCloud } from "../../utils/uploadCropImage";

// html2canvas is only available (and only needed) on web.
let html2canvas: any = null;
if (Platform.OS === "web") {
  try {
    html2canvas = require("html2canvas");
  } catch {
    console.warn("html2canvas not available");
  }
}

const asRecord = (settings: SocialTileTemplateSettings) =>
  settings as unknown as Record<string, unknown>;

interface UseTileExportArgs {
  /** The CollageContainer view to capture. */
  canvasRef: RefObject<View | null>;
  /** Current settings, stored on the crop so the tile can be reopened. */
  snapshot: SocialTileTemplateSettings;
  /** Clears selection outlines etc. and resolves once the canvas is clean. */
  prepareCapture: () => Promise<void>;
  /** Called once the tile is persisted. */
  onSaved: () => void;
}

/**
 * Capture the canvas and either save it to the crop or share it.
 * Persistence mirrors the original Preview step: web uploads immediately,
 * native stores a local file and flags it for upload on the next sync.
 */
export function useTileExport({
  canvasRef,
  snapshot,
  prepareCapture,
  onSaved,
}: UseTileExportArgs) {
  const cropCtx = useCrop();
  const {
    upsertCropEntry,
    activeGardenId,
    updateCropImageMeta,
    updateCropTileTemplate,
  } = useGarden();
  const { crop, books, selectedCovers, previewImageStates } = useSocialTile();

  const [isSaving, setIsSaving] = useState(false);
  const [isSharing, setIsSharing] = useState(false);
  const [saved, setSaved] = useState(false);

  // True in the HarvestScreen flow (crop live in CropContext); false when
  // opened from GardenScreen.
  const cropInContext = !!cropCtx.crop;

  const hasCovers = selectedCovers.some(
    (url) => !previewImageStates.get(url)?.failed,
  );

  const capture = useCallback(async (): Promise<string | null> => {
    if (!hasCovers) {
      Alert.alert(
        "No covers selected",
        "Select at least one cover in the Covers tab first.",
      );
      return null;
    }
    await prepareCapture();
    if (!canvasRef.current) return null;
    if (Platform.OS === "web") {
      if (!html2canvas) throw new Error("html2canvas not available");
      const canvas = await html2canvas(canvasRef.current as any, {
        backgroundColor: null,
        scale: 2,
        logging: false,
      });
      return canvas.toDataURL("image/png");
    }
    return captureRef(canvasRef, {
      format: "png",
      quality: 1,
      result: "data-uri",
    });
  }, [canvasRef, hasCovers, prepareCapture]);

  const writeToDocuments = useCallback(
    async (dataUri: string): Promise<string> => {
      try {
        const fileName = `${crop?.id || "social_tile"}_social_${Date.now()}.png`;
        const dir = `${FileSystem.documentDirectory}images/`;
        const destUri = `${dir}${fileName}`;
        const dirInfo = await FileSystem.getInfoAsync(dir.slice(0, -1));
        if (!dirInfo.exists) {
          await FileSystem.makeDirectoryAsync(dir.slice(0, -1), {
            intermediates: true,
          });
        }
        await FileSystem.writeAsStringAsync(
          destUri,
          dataUri.replace(/^data:image\/\w+;base64,/, ""),
          { encoding: FileSystem.EncodingType.Base64 },
        );
        return destUri;
      } catch (err) {
        console.error("[SocialTileEditor] Error saving to file system:", err);
        return dataUri;
      }
    },
    [crop?.id],
  );

  /** Writes image metadata + tile settings through whichever context owns the crop. */
  const persist = useCallback(
    async (image: { localUri?: string; remoteUrl?: string }) => {
      if (!crop?.id) return;
      const isRemote = !!image.remoteUrl;
      if (cropInContext) {
        if (isRemote) cropCtx.updateCropImageRemote(image.remoteUrl!);
        else cropCtx.updateCropImage(image.localUri!);
        upsertCropEntry({
          id: crop.id,
          name: crop.name,
          notes: crop.notes,
          type: crop.type,
          bookCount: books.filter((b) => !b.deleted).length,
          dateCreated: crop.dateCreated,
          lastEdited: new Date().toISOString(),
          lastSyncedAt: crop.lastSyncedAt,
          isDeleted: crop.isDeleted,
          isLocalOnly: crop.isLocalOnly,
          isDirty: true,
          localImageUri: isRemote ? undefined : image.localUri,
          remoteImageUrl: isRemote ? image.remoteUrl : crop.remoteImageUrl,
          imageNeedsUpload: !isRemote,
          searchParams: crop.searchParams,
        });
        cropCtx.updateCropTileTemplate(asRecord(snapshot));
        await cropCtx.forceSave();
      } else {
        await updateCropImageMeta(
          crop.id,
          isRemote
            ? {
                remoteImageUrl: image.remoteUrl,
                localImageUri: null,
                imageNeedsUpload: false,
              }
            : { localImageUri: image.localUri, imageNeedsUpload: true },
        );
        await updateCropTileTemplate(crop.id, asRecord(snapshot));
      }
    },
    [
      crop,
      books,
      cropCtx,
      cropInContext,
      snapshot,
      upsertCropEntry,
      updateCropImageMeta,
      updateCropTileTemplate,
    ],
  );

  const save = useCallback(async () => {
    setIsSaving(true);
    try {
      const dataUri = await capture();
      if (!dataUri) return;

      if (Platform.OS === "web") {
        // Data URIs cannot be persisted on web, so upload straight away.
        if (!crop?.id) throw new Error("No crop loaded");
        const upload = await uploadCropImageToCloud(
          activeGardenId ?? "",
          crop.id,
          dataUri,
        );
        if (!upload.success || !upload.remoteImageUrl) {
          throw new Error("Image upload failed");
        }
        await persist({ remoteUrl: upload.remoteImageUrl });
      } else {
        const localUri = await writeToDocuments(dataUri);
        await persist({ localUri });
      }
      setSaved(true);
      onSaved();
    } catch (err) {
      console.error("[SocialTileEditor] Save error:", err);
      Alert.alert(
        "Save failed",
        "Could not save the tile. Check your connection and try again.",
      );
    } finally {
      setIsSaving(false);
    }
  }, [activeGardenId, capture, crop?.id, onSaved, persist, writeToDocuments]);

  const share = useCallback(async () => {
    setIsSharing(true);
    try {
      const dataUri = await capture();
      if (!dataUri) return;

      if (Platform.OS === "web") {
        const link = document.createElement("a");
        link.download = `social_tile_${Date.now()}.png`;
        link.href = dataUri;
        link.click();
        return;
      }

      const fileUri = `${FileSystem.cacheDirectory}social_tile_share_${Date.now()}.png`;
      await FileSystem.writeAsStringAsync(
        fileUri,
        dataUri.replace(/^data:image\/\w+;base64,/, ""),
        { encoding: FileSystem.EncodingType.Base64 },
      );
      if (!(await Sharing.isAvailableAsync())) {
        Alert.alert(
          "Sharing unavailable",
          "Sharing is not supported on this device.",
        );
        return;
      }
      await Sharing.shareAsync(fileUri, {
        mimeType: "image/png",
        dialogTitle: "Share your social tile",
      });
    } catch (err) {
      console.error("[SocialTileEditor] Share error:", err);
      Alert.alert("Share failed", "Could not share the tile. Please try again.");
    } finally {
      setIsSharing(false);
    }
  }, [capture]);

  return { save, share, isSaving, isSharing, saved };
}
