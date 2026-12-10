import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  View,
  Text,
  StyleSheet,
  Alert,
  Platform,
  ScrollView,
  LayoutChangeEvent,
  useWindowDimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Button from "../../components/Button";
import { captureRef } from "react-native-view-shot";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { useNavigation } from "@react-navigation/native";
import { StackNavigationProp } from "@react-navigation/stack";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";
import { useSettings } from "../../context/EndpointSettings";
import { useSocialTile } from "../context/SocialTileContext";
import { useStepPreviewGeometry } from "../hooks/useStepPreviewGeometry";
import {
  fetchTileTemplatesFromDatabase,
  mapRecordToSocialTileTemplate,
  upsertTileTemplatesBatchToDatabase,
} from "../../api/tileTemplateData";
import { useCrop } from "../../context/crop/CropContext";
import { useGarden } from "../../context/garden/GardenContext";
import { uploadCropImageToCloud } from "../../utils/uploadCropImage";
import SaveTemplateModal from "../components/SaveTemplateModal";
import TemplateSection from "../components/TemplateSection";
import { SocialTileTemplate } from "../utils/textTileUtils";
import CollageContainer from "../components/CollageContainer";
import CollagePreview from "../components/CollagePreview";
import DrawingLayer from "../components/DrawingLayer";
import { denormaliseDrawingPaths } from "../utils/drawingCoordUtils";
import { SVG_STICKER_ASSETS } from "../constants/svgStickerAssets";
import IconLayer from "../components/IconLayer";
import { SPACING, TYPOGRAPHY } from "../DesignSystem";

// Import html2canvas only on web
let html2canvas: any = null;
if (Platform.OS === "web") {
  try {
    html2canvas = require("html2canvas");
  } catch {
    console.warn("html2canvas not available");
  }
}

const ASPECT_MAP: Record<string, number> = {
  portrait: 3 / 4,
  square: 1,
  landscape: 4 / 3,
};

const asTileTemplateRecord = (
  settings: SocialTileTemplate["settings"],
): Record<string, unknown> => settings as unknown as Record<string, unknown>;

interface Step6PreviewProps {
  saveFnRef?: React.MutableRefObject<(() => void) | null>;
  onSavingChange?: (saving: boolean) => void;
}

const Step6Preview: React.FC<Step6PreviewProps> = ({
  saveFnRef,
  onSavingChange,
}) => {
  const { colours } = useTheme();
  const s = styles(colours);
  const navigation = useNavigation<StackNavigationProp<any>>();
  const cropCtx = useCrop();
  const {
    upsertCropEntry,
    activeGardenId,
    updateCropImageMeta,
    updateCropTileTemplate,
    saveTileTemplate,
    renameTileTemplate,
    tileTemplates,
    mergeTileTemplates,
  } = useGarden();

  const {
    crop,
    books,
    selectedPreset,
    backgroundColors,
    backgroundType,
    gradientDirection,
    backgroundImage,
    selectedCovers,
    selectedLayout,
    layoutMode,
    coverSize,
    hGap,
    vGap,
    gridOffsetX,
    gridOffsetY,
    scatteredOptions,
    shuffleKey,
    borderWidth,
    borderColor,
    borderStyle,
    framePreset,
    coverBorderRadius,
    coverRotation,
    computeTextLabels,
    cachedImages,
    downloadingImages,
    previewImageStates,
    handlePreviewImageLoad,
    goToStep,
    randomizeSettings,
    getTemplateSnapshot,
    applyTemplate,
    drawingPaths,
    iconSlot,
  } = useSocialTile();

  const { serverlessUrl } = useSettings();

  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const isLandscape = screenWidth > screenHeight;
  const { isWide, previewWidth, previewHeight, previewColWidth } =
    useStepPreviewGeometry(
      ASPECT_MAP[selectedPreset.aspectRatio] ?? 1,
      isLandscape,
    );

  const collageWidth = previewWidth;
  const collageHeight = previewHeight;

  const [isSaving, setIsSaving] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isSharing, setIsSharing] = useState(false);
  const [savedUri, setSavedUri] = useState<string | null>(null);
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [templateSavedFeedback, setTemplateSavedFeedback] = useState(false);
  const [renameTargetId, setRenameTargetId] = useState<string | null>(null);
  const [canvasAreaLayout, setCanvasAreaLayout] = useState({
    width: 0,
    height: 0,
  });
  const collageRef = useRef<View>(null);
  const isBusy = isSaving || isSharing || isSyncing;

  const handleCanvasAreaLayout = useCallback((e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setCanvasAreaLayout({ width, height });
  }, []);

  // True when a crop is loaded into CropContext (HarvestScreen flow).
  // False when accessed directly from GardenScreen via CropActionModal.
  const cropInContext = !!cropCtx.crop;

  const validCovers = React.useMemo(
    () => selectedCovers.filter((url) => !previewImageStates.get(url)?.failed),
    [selectedCovers, previewImageStates],
  );

  // For mobile layouts, constrain the collage to the measured canvas area so
  // portrait and square presets don't overflow the panel. Wide layouts use the
  // hook values unchanged.
  const { displayW, displayH } = React.useMemo(() => {
    if (
      isWide ||
      canvasAreaLayout.width === 0 ||
      canvasAreaLayout.height === 0
    ) {
      return { displayW: collageWidth, displayH: collageHeight };
    }
    const pad = SPACING.lg;
    const availW = canvasAreaLayout.width - pad * 2;
    const availH = canvasAreaLayout.height - pad * 2;
    if (availW <= 0 || availH <= 0) {
      return { displayW: collageWidth, displayH: collageHeight };
    }
    const ar = collageWidth / collageHeight;
    let w = availW;
    let h = w / ar;
    if (h > availH) {
      h = availH;
      w = h * ar;
    }
    return {
      displayW: Math.floor(Math.max(1, w)),
      displayH: Math.floor(Math.max(1, h)),
    };
  }, [isWide, canvasAreaLayout, collageWidth, collageHeight]);

  const textLabels = React.useMemo(
    () => computeTextLabels(displayW, displayH),
    [computeTextLabels, displayW, displayH],
  );

  // Denormalise drawing paths from the 0-1 context representation to the
  // pixel coordinate space of this step's measured canvas.
  const denormPaths = React.useMemo(
    () => denormaliseDrawingPaths(drawingPaths, displayW, displayH),
    [drawingPaths, displayW, displayH],
  );

  // ── Save data URI to file system ─────────────────────────────────────────
  const saveDataUriToFileSystem = useCallback(
    async (dataUri: string): Promise<string> => {
      if (Platform.OS === "web") return dataUri;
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
        const base64 = dataUri.replace(/^data:image\/\w+;base64,/, "");
        await FileSystem.writeAsStringAsync(destUri, base64, {
          encoding: FileSystem.EncodingType.Base64,
        });
        return destUri;
      } catch (err) {
        console.error("[SocialTileScreen] Error saving to file system:", err);
        return dataUri;
      }
    },
    [crop?.id],
  );

  // ── Capture and save ──────────────────────────────────────────────────────
  const handleSave = useCallback(async () => {
    if (!collageRef.current || validCovers.length === 0) {
      Alert.alert(
        "No Covers Selected",
        "Please go back and select at least one cover image.",
      );
      return;
    }

    setIsSaving(true);
    onSavingChange?.(true);
    try {
      let imageUri: string;

      if (Platform.OS === "web") {
        if (!html2canvas) throw new Error("html2canvas not available");
        const canvas = await html2canvas(collageRef.current as any, {
          backgroundColor: null,
          scale: 2,
          logging: false,
        });
        imageUri = canvas.toDataURL("image/png");

        // On web, data URIs cannot survive IndexedDB sanitization and cannot be
        // used as localImageUri. Upload to Firebase immediately so we have a
        // stable remote URL to persist, mirroring what the native sync flow does
        // lazily during the bulk-upload step.
        if (!crop?.id) throw new Error("No crop loaded");
        const uploadResult = await uploadCropImageToCloud(
          activeGardenId ?? "",
          crop.id,
          imageUri,
        );
        if (!uploadResult.success || !uploadResult.remoteImageUrl) {
          throw new Error(
            "Image upload failed. Please check your connection and try again.",
          );
        }
        const remoteUrl = uploadResult.remoteImageUrl;
        if (cropInContext) {
          // HarvestScreen flow: crop is live in CropContext — update via context
          // so the reducer stamps lastEdited and forceSave writes to SQLite.
          cropCtx.updateCropImageRemote(remoteUrl);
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
            localImageUri: undefined,
            remoteImageUrl: remoteUrl,
            imageNeedsUpload: false,
            searchParams: crop.searchParams,
          });
          cropCtx.updateCropTileTemplate(
            asTileTemplateRecord(getTemplateSnapshot()),
          );
          await cropCtx.forceSave();
        } else {
          // GardenScreen flow: no crop in CropContext — persist directly via
          // GardenContext so lastEdited + isDirty are written to SQLite and the
          // crop is picked up by the next sync.
          await updateCropImageMeta(crop.id, {
            remoteImageUrl: remoteUrl,
            localImageUri: null,
            imageNeedsUpload: false,
          });
          await updateCropTileTemplate(
            crop.id,
            asTileTemplateRecord(getTemplateSnapshot()),
          );
        }
        setSavedUri(remoteUrl);
      } else {
        imageUri = await captureRef(collageRef, {
          format: "png",
          quality: 1,
          result: "data-uri",
        });

        const finalUri = await saveDataUriToFileSystem(imageUri);

        if (crop?.id) {
          if (cropInContext) {
            // HarvestScreen flow: crop is live in CropContext — update via
            // context so the reducer stamps lastEdited and forceSave writes
            // to SQLite.
            cropCtx.updateCropImage(finalUri);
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
              localImageUri: finalUri ?? undefined,
              remoteImageUrl: crop.remoteImageUrl,
              imageNeedsUpload: true,
              searchParams: crop.searchParams,
            });
            cropCtx.updateCropTileTemplate(
              asTileTemplateRecord(getTemplateSnapshot()),
            );
            await cropCtx.forceSave();
          } else {
            // GardenScreen flow: no crop in CropContext — persist directly via
            // GardenContext so lastEdited + isDirty are written to SQLite and
            // the crop is picked up by the next sync.
            await updateCropImageMeta(crop.id, {
              localImageUri: finalUri,
              imageNeedsUpload: true,
            });
            await updateCropTileTemplate(
              crop.id,
              asTileTemplateRecord(getTemplateSnapshot()),
            );
          }
        }

        setSavedUri(finalUri);
      }

      // Navigate back after a short success delay
      setTimeout(() => {
        navigation.goBack();
      }, 1800);
    } catch (err) {
      console.error("[SocialTileScreen] Save error:", err);
      Alert.alert("Save Failed", "Could not save the tile. Please try again.");
    } finally {
      setIsSaving(false);
      onSavingChange?.(false);
    }
  }, [
    validCovers,
    collageRef,
    saveDataUriToFileSystem,
    crop,
    books,
    cropCtx,
    cropInContext,
    upsertCropEntry,
    updateCropImageMeta,
    updateCropTileTemplate,
    getTemplateSnapshot,
    activeGardenId,
    navigation,
    onSavingChange,
  ]);

  // ── Capture and share (no crop storage) ──────────────────────────────────
  const handleShare = useCallback(async () => {
    if (!collageRef.current || validCovers.length === 0) {
      Alert.alert(
        "No Covers Selected",
        "Please go back and select at least one cover image.",
      );
      return;
    }

    setIsSharing(true);
    try {
      let imageUri: string;

      if (Platform.OS === "web") {
        if (!html2canvas) throw new Error("html2canvas not available");
        const canvas = await html2canvas(collageRef.current as any, {
          backgroundColor: null,
          scale: 2,
          logging: false,
        });
        imageUri = canvas.toDataURL("image/png");
        // Web fallback: trigger a download
        const link = document.createElement("a");
        link.download = `social_tile_${Date.now()}.png`;
        link.href = imageUri;
        link.click();
        return;
      }

      imageUri = await captureRef(collageRef, {
        format: "png",
        quality: 1,
        result: "data-uri",
      });

      // Write to cache dir (temp only — not saved to crop)
      const fileName = `social_tile_share_${Date.now()}.png`;
      const fileUri = `${FileSystem.cacheDirectory}${fileName}`;
      const base64 = imageUri.replace(/^data:image\/\w+;base64,/, "");
      await FileSystem.writeAsStringAsync(fileUri, base64, {
        encoding: FileSystem.EncodingType.Base64,
      });

      const isAvailable = await Sharing.isAvailableAsync();
      if (!isAvailable) {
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
      console.error("[SocialTileScreen] Share error:", err);
      Alert.alert(
        "Share Failed",
        "Could not share the tile. Please try again.",
      );
    } finally {
      setIsSharing(false);
    }
  }, [validCovers, collageRef]);

  const hasSaved = !!savedUri;

  // Register handleSave into the ref so the parent (WizardChrome footer) can call it.
  useEffect(() => {
    if (saveFnRef) saveFnRef.current = handleSave;
    return () => {
      if (saveFnRef) saveFnRef.current = null;
    };
  }, [saveFnRef, handleSave]);

  const handleSyncTemplates = useCallback(async () => {
    if (!activeGardenId || !serverlessUrl) {
      Alert.alert("Sync Failed", "No garden or server URL configured.");
      return;
    }
    setIsSyncing(true);
    try {
      // Step 1: upload all local templates (including deleted tombstones)
      if (tileTemplates.length > 0) {
        await upsertTileTemplatesBatchToDatabase(
          serverlessUrl,
          tileTemplates,
          activeGardenId,
        );
      }
      // Step 2: download and merge (include deleted so server-side soft-deletes propagate locally)
      const records = await fetchTileTemplatesFromDatabase(
        serverlessUrl,
        activeGardenId,
        true,
      );
      const incoming = records.map(mapRecordToSocialTileTemplate);
      mergeTileTemplates(incoming);
    } catch (err: any) {
      Alert.alert(
        "Sync Failed",
        err?.message ?? "An unexpected error occurred.",
      );
    } finally {
      setIsSyncing(false);
    }
  }, [activeGardenId, serverlessUrl, tileTemplates, mergeTileTemplates]);

  const handleTemplateSaved = useCallback(
    (name: string) => {
      if (renameTargetId) {
        renameTileTemplate(renameTargetId, name);
        setRenameTargetId(null);
      } else {
        const snapshot = getTemplateSnapshot();
        saveTileTemplate(name, snapshot);
        setTemplateSavedFeedback(true);
        setTimeout(() => setTemplateSavedFeedback(false), 2500);
      }
      setShowSaveModal(false);
    },
    [getTemplateSnapshot, saveTileTemplate, renameTileTemplate, renameTargetId],
  );

  const handleTemplateLoaded = useCallback(
    (template: SocialTileTemplate) => {
      applyTemplate(template.settings);
    },
    [applyTemplate],
  );

  const canvas = (
    <View style={s.canvasFill}>
      <CollageContainer
        ref={collageRef}
        collageWidth={displayW}
        collageHeight={displayH}
        backgroundType={backgroundType}
        backgroundColors={backgroundColors}
        backgroundImage={backgroundImage}
        gradientDirection={gradientDirection}
      >
        <CollagePreview
          selectedLayout={selectedLayout}
          selectedCovers={validCovers}
          collageWidth={displayW}
          collageHeight={displayH}
          cachedImages={cachedImages}
          downloadingImages={downloadingImages}
          previewImageStates={previewImageStates}
          onPreviewImageLoad={handlePreviewImageLoad}
          coverSize={coverSize}
          layoutMode={layoutMode}
          scatteredOptions={scatteredOptions}
          shuffleKey={shuffleKey}
          hGap={hGap}
          vGap={vGap}
          gridOffsetX={gridOffsetX}
          gridOffsetY={gridOffsetY}
          borderWidth={borderWidth}
          borderColor={borderColor}
          borderStyle={borderStyle}
          framePreset={framePreset}
          coverBorderRadius={coverBorderRadius}
          coverRotation={coverRotation}
          textLabels={textLabels}
          textModeActive={false}
          iconLayer={
            iconSlot?.enabled ? (
              <IconLayer
                iconSlot={iconSlot}
                canvasWidth={displayW}
                canvasHeight={displayH}
              />
            ) : undefined
          }
        />
        <DrawingLayer
          drawingEnabled={false}
          drawingPaths={denormPaths}
          collageWidth={displayW}
          collageHeight={displayH}
          svgStickerAssets={SVG_STICKER_ASSETS}
        />
      </CollageContainer>
    </View>
  );

  const actionContent = hasSaved ? (
    <View style={s.successRow}>
      <Ionicons name="checkmark-circle" size={24} color="#4caf50" />
      <Text style={s.successText}>Saved! Returning…</Text>
    </View>
  ) : (
    <>
      <Text style={s.previewLabel}>
        {selectedPreset.label} · {selectedPreset.description}
      </Text>
      <View style={s.btnRow}>
        <Button
          label="Create New"
          icon="add-circle-outline"
          variant="neutral"
          size="md"
          onPress={() => goToStep(1)}
          disabled={isBusy}
        />
        <Button
          label="Random"
          icon="shuffle-outline"
          variant="neutral"
          size="md"
          onPress={randomizeSettings}
          disabled={isBusy}
        />
        <Button
          label={isSharing ? "Sharing…" : "Share"}
          icon="share-social-outline"
          variant="secondary"
          size="md"
          onPress={handleShare}
          disabled={isBusy}
          loading={isSharing}
        />
        <Button
          label={templateSavedFeedback ? "Saved!" : "Save as Template"}
          icon={templateSavedFeedback ? "checkmark-circle" : "bookmark-outline"}
          variant={templateSavedFeedback ? "neutral" : "secondary"}
          size="md"
          onPress={() => {
            setRenameTargetId(null);
            setShowSaveModal(true);
          }}
          disabled={isBusy || templateSavedFeedback}
        />
      </View>
    </>
  );

  return (
    <View style={s.root}>
      {isWide ? (
        <View style={s.rowLayout}>
          <View style={[s.previewColumn, { width: previewColWidth }]}>
            {canvas}
          </View>
          <View style={s.panelColumn}>
            <ScrollView
              style={s.panelColumn}
              contentContainerStyle={s.panelContent}
              showsVerticalScrollIndicator={false}
            >
              {actionContent}
              <TemplateSection
                onLoadTemplate={handleTemplateLoaded}
                onRenameRequest={(tpl) => {
                  setRenameTargetId(tpl.id);
                  setShowSaveModal(true);
                }}
                onSync={handleSyncTemplates}
                isSyncing={isSyncing}
                isBusy={isBusy}
              />
              <View style={{ height: SPACING.xxl }} />
            </ScrollView>
          </View>
        </View>
      ) : (
        <>
          <View style={s.previewPanel}>{canvas}</View>
          <ScrollView
            style={s.mobilePanel}
            contentContainerStyle={s.mobilePanelContent}
            showsVerticalScrollIndicator={false}
          >
            {actionContent}
            <TemplateSection
              onLoadTemplate={handleTemplateLoaded}
              onRenameRequest={(tpl) => {
                setRenameTargetId(tpl.id);
                setShowSaveModal(true);
              }}
              onSync={handleSyncTemplates}
              isSyncing={isSyncing}
              isBusy={isBusy}
            />
          </ScrollView>
        </>
      )}
      <SaveTemplateModal
        visible={showSaveModal}
        initialName={
          renameTargetId
            ? (tileTemplates.find((t) => t.id === renameTargetId)?.name ?? "")
            : undefined
        }
        onClose={() => {
          setShowSaveModal(false);
          setRenameTargetId(null);
        }}
        onSave={handleTemplateSaved}
      />
    </View>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: colours.background,
    },
    // ── Wide layout ──────────────────────────────────────────────
    rowLayout: { flex: 1, flexDirection: "row" },
    previewColumn: {
      alignItems: "center",
      justifyContent: "center",
      borderRightWidth: 1,
      borderRightColor: colours.border,
    },
    panelColumn: { flex: 1, backgroundColor: colours.background },
    panelContent: { padding: SPACING.lg, gap: SPACING.md },
    // ── Mobile layout ──────────────────────────────────────────
    previewPanel: {
      alignItems: "center",
      paddingVertical: SPACING.md,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
      backgroundColor: colours.background,
    },
    mobilePanel: {
      flex: 1,
      backgroundColor: colours.panelBackground,
    },
    mobilePanelContent: {
      paddingHorizontal: SPACING.lg,
      paddingVertical: SPACING.sm,
      gap: SPACING.sm,
    },
    canvasArea: {
      flex: 1,
      padding: SPACING.lg,
    },
    canvasFill: {
      justifyContent: "center",
      alignItems: "center",
    },
    saveFooter: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      paddingVertical: SPACING.sm,
    },
    // ── Action content ─────────────────────────────────────────
    previewLabel: {
      fontSize: TYPOGRAPHY.bodySmall.fontSize,
      color: colours.idleText ?? colours.text,
      textAlign: "center",
      marginBottom: SPACING.sm,
    },
    btnRow: {
      flexDirection: "row",
      justifyContent: "center",
      gap: SPACING.md,
      flexWrap: "wrap",
    },
    successRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: SPACING.sm,
      paddingVertical: SPACING.sm,
    },
    successText: {
      fontSize: TYPOGRAPHY.bodyMedium.fontSize,
      fontWeight: "600",
      color: "#4caf50",
    },
  });

export default Step6Preview;
