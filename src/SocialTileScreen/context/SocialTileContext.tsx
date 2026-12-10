import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Book, Crop } from "../../types/types";
import { useCrop } from "../../context/crop/CropContext";
import { useGarden } from "../../context/garden/GardenContext";
import { useSettings } from "../../context/EndpointSettings";
import { useTheme } from "../../context/ThemeContext";
import {
  Layout,
  AspectRatio,
  LayoutMode,
  ScatteredOptions,
} from "../components/LayoutSelector";
import {
  useImageCache,
  CachedImage,
  PreviewImageState,
} from "../hooks/useImageCache";
import { useCoverSelection } from "../hooks/useCoverSelection";
import {
  SocialMediaPreset,
  DEFAULT_PRESET,
  SOCIAL_MEDIA_PRESETS,
} from "../constants/socialMediaPresets";
import {
  BACKGROUND_PRESETS,
  ALL_BACKGROUND_PRESETS,
  GRID_MIN,
  GRID_MAX,
  makeLayout,
  FRAME_STYLE_PRESETS,
  resolvePresetImageUri,
} from "../constants/sharedPresets";
import {
  TextTileSlot,
  DEFAULT_TITLE_SLOT,
  DEFAULT_SUBTITLE_SLOT,
  slotsToTextLabels,
  IconSlot,
  DEFAULT_ICON_SLOT,
  SocialTileTemplateSettings,
} from "../utils/textTileUtils";
import { DrawingPath } from "../components/DrawingLayer";
import {
  normaliseDrawingPaths,
  denormaliseDrawingPaths,
  computeTemplateCanvasDims,
} from "../utils/drawingCoordUtils";

// ─── Frame preset type ─────────────────────────────────────────────────────
export type FramePreset = "none" | "solid" | "glow";

// ─── Default layouts per aspect ratio ────────────────────────────────────────

const defaultLayout = (aspectRatio: AspectRatio): Layout => {
  switch (aspectRatio) {
    case "portrait":
      return makeLayout(2, 3, "portrait");
    case "landscape":
      return makeLayout(3, 2, "landscape");
    default:
      return makeLayout(3, 3, "square");
  }
};

// ─── Context type ─────────────────────────────────────────────────────────────

export interface SocialTileContextType {
  // ── Step navigation ─────────────────────────────────────────────────────
  currentStep: number;
  totalSteps: number;
  goToStep: (step: number) => void;
  nextStep: () => void;
  prevStep: () => void;

  // ── Crop / books ─────────────────────────────────────────────────────────
  crop: Omit<Crop, "books"> | null;
  books: Book[];

  // ── Step 1: Resolution ───────────────────────────────────────────────────
  selectedPreset: SocialMediaPreset;
  setSelectedPreset: (preset: SocialMediaPreset) => void;

  // ── Step 2: Background ────────────────────────────────────────────────────
  backgroundColors: string[];
  setBackgroundColors: (colors: string[]) => void;
  backgroundType: "gradient" | "image";
  setBackgroundType: (type: "gradient" | "image") => void;
  gradientDirection: "horizontal" | "vertical" | "diagonal" | "radial";
  setGradientDirection: (
    dir: "horizontal" | "vertical" | "diagonal" | "radial",
  ) => void;
  backgroundImage: string | null;
  setBackgroundImage: (uri: string | null) => void;
  /** ID of the active BackgroundPreset; null when using a custom/camera image or custom gradient. */
  backgroundPresetId: string | null;
  setBackgroundPresetId: (id: string | null) => void;
  /** How a background image is scaled to fill the canvas. */
  backgroundImageFit: "cover" | "contain" | "stretch";
  setBackgroundImageFit: (fit: "cover" | "contain" | "stretch") => void;

  // ── Step 3: Covers ────────────────────────────────────────────────────────
  availableCovers: string[];
  selectedCovers: string[];
  toggleCover: (url: string) => void;
  deselectAll: () => void;
  layoutMode: LayoutMode;
  setLayoutMode: (mode: LayoutMode) => void;
  selectedLayout: Layout;
  setSelectedLayout: (layout: Layout) => void;
  /** Set layout AND auto-fill covers to the new capacity */
  selectLayout: (layout: Layout) => void;
  /** Randomly repick covers to fill the current grid */
  shuffleCovers: () => void;
  coverShuffleKey: number;
  bumpCoverShuffle: () => void;

  // ── Step 3 extras: grid spacing ─────────────────────────────────────────────
  hGap: number;
  setHGap: (gap: number) => void;
  vGap: number;
  setVGap: (gap: number) => void;
  // Grid centrepoint offset (-1..+1, 0 = centred)
  gridOffsetX: number;
  setGridOffsetX: (v: number) => void;
  gridOffsetY: number;
  setGridOffsetY: (v: number) => void;

  // ── Step 4: Styling ────────────────────────────────────────────────────────
  coverSize: number;
  setCoverSize: (size: number) => void;
  borderWidth: number;
  setBorderWidth: (w: number) => void;
  borderColor: string;
  setBorderColor: (c: string) => void;
  borderStyle: "solid" | "dashed" | "dotted";
  setBorderStyle: (s: "solid" | "dashed" | "dotted") => void;
  scatteredOptions: ScatteredOptions;
  setScatteredOptions: (opts: ScatteredOptions) => void;
  scatteredCoverCount: number;
  setScatteredCoverCount: (n: number) => void;
  shuffleKey: number;
  bumpShuffle: () => void;
  /** Randomly select n covers from the available pool. */
  selectRandom: (n: number) => void;
  framePreset: FramePreset;
  setFramePreset: (preset: FramePreset) => void;
  coverBorderRadius: number;
  setCoverBorderRadius: (r: number) => void;
  /** Global rotation degrees for all grid-mode covers (0 = upright). */
  coverRotation: number;
  setCoverRotation: (deg: number) => void;

  // ── Step 5: Text ──────────────────────────────────────────────────────────
  titleSlot: TextTileSlot;
  setTitleSlot: (slot: TextTileSlot) => void;
  subtitleSlot: TextTileSlot;
  setSubtitleSlot: (slot: TextTileSlot) => void;
  iconSlot: IconSlot;
  setIconSlot: (slot: IconSlot) => void;
  /** Derive pixel-correct TextLabel array for a given canvas size. */
  computeTextLabels: (
    canvasWidth: number,
    canvasHeight: number,
  ) => ReturnType<typeof slotsToTextLabels>;

  /** Apply a fully-random combination of settings from all preset steps. */
  randomizeSettings: () => void;

  // ── Templates ─────────────────────────────────────────────────────────────
  /** Capture current step 1–5 settings as a portable template snapshot. */
  getTemplateSnapshot: () => SocialTileTemplateSettings;
  /** Apply a previously-saved template snapshot to the wizard state. */
  applyTemplate: (settings: SocialTileTemplateSettings) => void;

  // ── Step 7: Drawing ───────────────────────────────────────────────────────
  drawingPaths: DrawingPath[];
  setDrawingPaths: (paths: DrawingPath[]) => void;
  clearDrawingPaths: () => void;
  /** Canonical pixel dimensions of the Step6 collage canvas — set by Step6, read by Step7 */
  previewCollageDims: { width: number; height: number } | null;
  setPreviewCollageDims: (dims: { width: number; height: number }) => void;

  // ── Image cache (shared across steps) ────────────────────────────────────
  cachedImages: Map<string, CachedImage>;
  downloadingImages: Set<string>;
  previewImageStates: Map<string, PreviewImageState>;
  handlePreviewImageLoad: (url: string, success: boolean) => void;
}

// ─── Context ──────────────────────────────────────────────────────────────────

const SocialTileCtx = createContext<SocialTileContextType | undefined>(
  undefined,
);

export interface SocialTileProviderProps {
  /** Route-param crop — used as fallback when CropContext is empty */
  paramCrop: Crop;
  /** Route-param books — used as fallback when CropContext is empty */
  paramBooks: Book[];
  children: React.ReactNode;
}

// ─── Provider ─────────────────────────────────────────────────────────────────

export const SocialTileProvider: React.FC<SocialTileProviderProps> = ({
  paramCrop,
  paramBooks,
  children,
}) => {
  const cropCtx = useCrop();
  const { activeGardenId } = useGarden();
  const { serverlessUrl } = useSettings();
  const { preferredCoverImageSize } = useTheme();

  // Track whether *this* provider initiated the CropContext load so we only
  // call unloadCrop on unmount when we own the lifecycle.
  const didLoadRef = useRef(false);

  // If the target crop isn't already loaded into CropContext (e.g. when entering
  // from GardenScreen rather than from HarvestScreen), load it now.
  // Mirror the same guard used in HarvestScreen.
  useEffect(() => {
    if (!paramCrop?.id || !activeGardenId) return;
    if (cropCtx.crop?.id !== paramCrop.id) {
      didLoadRef.current = true;
      cropCtx.loadCrop(paramCrop.id, activeGardenId);
    }
    return () => {
      if (didLoadRef.current) {
        didLoadRef.current = false;
        cropCtx.unloadCrop();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paramCrop?.id, activeGardenId]);

  // SocialTile should honor the crop selected from the current route. If a
  // different crop is already loaded in CropContext (e.g. from HarvestScreen),
  // do not let that stale in-memory crop override the clicked target crop.
  const targetCropId = paramCrop?.id;
  const isTargetCropLoaded = cropCtx.crop?.id === targetCropId;
  const crop = isTargetCropLoaded ? (cropCtx.crop ?? paramCrop) : paramCrop;
  const books = useMemo(
    () =>
      (isTargetCropLoaded && cropCtx.localBooks.length > 0
        ? cropCtx.localBooks
        : paramBooks
      ).filter((b) => !b.deleted),
    [cropCtx.localBooks, isTargetCropLoaded, paramBooks],
  );

  // ── Step navigation ─────────────────────────────────────────────────────
  const TOTAL_STEPS = 4;
  // Open directly on the preview; user can navigate back to any standard step.
  const [currentStep, setCurrentStep] = useState(TOTAL_STEPS);

  const goToStep = useCallback(
    (step: number) => setCurrentStep(Math.max(1, Math.min(TOTAL_STEPS, step))),
    [],
  );
  const nextStep = useCallback(
    () => setCurrentStep((s) => Math.min(TOTAL_STEPS, s + 1)),
    [],
  );
  const prevStep = useCallback(
    () => setCurrentStep((s) => Math.max(1, s - 1)),
    [],
  );

  // ── Step 1: Resolution ───────────────────────────────────────────────────
  const [selectedPreset, setSelectedPreset] =
    useState<SocialMediaPreset>(DEFAULT_PRESET);

  // ── Step 2: Background ────────────────────────────────────────────────────
  const [backgroundColors, setBackgroundColors] = useState<string[]>([
    "#2c3e50",
    "#3498db",
  ]);
  const [backgroundType, setBackgroundType] = useState<"gradient" | "image">(
    "gradient",
  );
  const [gradientDirection, setGradientDirection] = useState<
    "horizontal" | "vertical" | "diagonal" | "radial"
  >("diagonal");
  const [backgroundImage, setBackgroundImage] = useState<string | null>(null);
  const [backgroundPresetId, setBackgroundPresetId] = useState<string | null>(
    null,
  );
  const [backgroundImageFit, setBackgroundImageFit] = useState<
    "cover" | "contain" | "stretch"
  >("cover");

  // ── Step 3: Covers ────────────────────────────────────────────────────────
  const [layoutMode, setLayoutMode] = useState<LayoutMode>("grid");
  const [selectedLayout, setSelectedLayout] = useState<Layout>(
    defaultLayout(selectedPreset.aspectRatio),
  );
  const [coverShuffleKey, setCoverShuffleKey] = useState(0);
  const bumpCoverShuffle = useCallback(
    () => setCoverShuffleKey((k) => k + 1),
    [],
  );

  // Update default layout when preset changes (e.g. Step 1 platform selection).
  // Skipped when randomizeSettings has already chosen a specific layout.
  useEffect(() => {
    if (suppressLayoutResetRef.current) {
      suppressLayoutResetRef.current = false;
      return;
    }
    setSelectedLayout(defaultLayout(selectedPreset.aspectRatio));
  }, [selectedPreset.aspectRatio]);

  // Cover selection hook (extracts unique cover URLs from books)
  const {
    availableCovers,
    selectedCovers,
    toggleCover,
    deselectAll,
    setCovers,
    selectRandom,
  } = useCoverSelection(
    books,
    layoutMode === "scattered" ? 24 : selectedLayout.maxCovers,
    serverlessUrl,
    preferredCoverImageSize,
  );

  // Ref that holds covers we want to apply once selectedLayout has updated
  // and useCoverSelection has re-instantiated with the new maxCovers cap.
  const pendingCoversRef = useRef<string[] | null>(null);
  // When randomizeSettings picks both a new preset AND a new layout in one
  // batch, the aspect-ratio effect below would overwrite the chosen layout
  // with the default. This flag tells the effect to skip that one reset.
  const suppressLayoutResetRef = useRef(false);

  // After selectedLayout changes, apply any pending cover set (deferred so the
  // hook's maxCovers cap is already correct on this render).
  useEffect(() => {
    if (pendingCoversRef.current === null) return;
    setCovers(pendingCoversRef.current);
    pendingCoversRef.current = null;
  }, [selectedLayout, setCovers]);

  const [scatteredCoverCount, setScatteredCoverCount] = useState(9);

  // Randomly repick covers — uses scatteredCoverCount in scattered mode
  const shuffleCovers = useCallback(() => {
    const count =
      layoutMode === "scattered"
        ? scatteredCoverCount
        : selectedLayout.maxCovers;
    selectRandom(count);
    setCoverShuffleKey((k) => k + 1);
  }, [selectRandom, layoutMode, scatteredCoverCount, selectedLayout.maxCovers]);

  // ── Step 3 extras: grid spacing ─────────────────────────────────────────────
  const [hGap, setHGap] = useState(0);
  const [vGap, setVGap] = useState(0);
  const [gridOffsetX, setGridOffsetX] = useState(0);
  const [gridOffsetY, setGridOffsetY] = useState(0);

  // ── Step 4: Styling ────────────────────────────────────────────────────────
  const [coverSize, setCoverSize] = useState(0.8);
  const [borderWidth, setBorderWidth] = useState(0);
  const [borderColor, setBorderColor] = useState("#000000");
  const [borderStyle, setBorderStyle] = useState<"solid" | "dashed" | "dotted">(
    "solid",
  );
  const [scatteredOptions, setScatteredOptions] = useState<ScatteredOptions>({
    randomSize: true,
    randomRotation: true,
    rotationRange: 15,
  });
  const [shuffleKey, setShuffleKey] = useState(0);
  const bumpShuffle = useCallback(() => setShuffleKey((k) => k + 1), []);
  const [framePreset, setFramePreset] = useState<FramePreset>("none");
  const [coverBorderRadius, setCoverBorderRadius] = useState(4);
  const [coverRotation, setCoverRotation] = useState(0);

  // ── Step 2B (legacy): Text ────────────────────────────────────────────────
  // Seeded empty and disabled — title/subtitle/icon are legacy-only and are
  // never auto-populated; they can still arrive via applyTemplate.
  const [titleSlot, setTitleSlot] = useState<TextTileSlot>({
    ...DEFAULT_TITLE_SLOT,
  });
  const [subtitleSlot, setSubtitleSlot] = useState<TextTileSlot>({
    ...DEFAULT_SUBTITLE_SLOT,
  });
  const [iconSlot, setIconSlot] = useState<IconSlot>(DEFAULT_ICON_SLOT);

  const computeTextLabels = useCallback(
    (canvasWidth: number, canvasHeight: number) =>
      slotsToTextLabels(titleSlot, subtitleSlot, canvasWidth, canvasHeight),
    [titleSlot, subtitleSlot],
  );
  // Stable ref so randomizeSettings can read the latest previewImageStates
  // without causing a temporal dead zone — useImageCache() is declared later
  // in this provider body, after randomizeSettings.
  const previewImageStatesRef = useRef<Map<string, PreviewImageState>>(
    new Map(),
  );
  // ── Randomize all steps ──────────────────────────────────────────────────
  const randomizeSettings = useCallback(() => {
    const pick = <T,>(arr: T[]): T =>
      arr[Math.floor(Math.random() * arr.length)];

    // ── Step 1: Resolution ───────────────────────────────────────────────
    // Pick from the three General presets only (not platform-specific ones).
    const GENERAL_PRESETS = SOCIAL_MEDIA_PRESETS.filter((p) =>
      ["custom-square", "custom-portrait", "custom-landscape"].includes(p.id),
    );
    const newPreset = pick(GENERAL_PRESETS);

    // ── Step 2: Background ───────────────────────────────────────────────
    const bg = pick(ALL_BACKGROUND_PRESETS);

    // ── Step 3: Layout mode + grid layout ────────────────────────────────
    // Always use grid mode for randomisation.
    const newLayoutMode: LayoutMode = "grid";
    // Filter available covers to only those that haven't already failed to
    // load — mirrors the same guard used in selectLayout / applyTemplate so
    // we never try to fill a layout with images we know are broken.
    // Use the ref (not the variable) to avoid a temporal dead zone: useImageCache
    // is called later in this provider body.
    const validAvailable = availableCovers.filter(
      (url) => !previewImageStatesRef.current.get(url)?.failed,
    );
    const validCount = validAvailable.length;
    // Build a random grid the valid cover pool can actually fill, preferring
    // grids of 4+ covers.
    const candidates: Layout[] = [];
    for (let c = GRID_MIN; c <= GRID_MAX; c++) {
      for (let r = GRID_MIN; r <= GRID_MAX; r++) {
        if (c * r <= validCount) {
          candidates.push(makeLayout(c, r, newPreset.aspectRatio));
        }
      }
    }
    const fourPlusLayouts = candidates.filter((l) => l.maxCovers >= 4);
    const fallbackPool = candidates.filter((l) => l.maxCovers > 1);
    const layoutPool =
      fourPlusLayouts.length > 0
        ? fourPlusLayouts
        : fallbackPool.length > 0
          ? fallbackPool
          : [makeLayout(1, 1, newPreset.aspectRatio)];
    const newLayout = pick(layoutPool);

    // ── Step 4: Frame style ──────────────────────────────────────────────
    const frame = pick(FRAME_STYLE_PRESETS);

    // ── Step 2B (legacy): Text & icon slots ──────────────────────────────
    // Forced off rather than left alone, so randomising also clears slots
    // inherited from a previously-loaded legacy template.
    const newTitleSlot: TextTileSlot = { ...titleSlot, enabled: false };
    const newSubtitleSlot: TextTileSlot = { ...subtitleSlot, enabled: false };
    const newIconSlot: IconSlot = { ...iconSlot, enabled: false };

    // ── Cover population ─────────────────────────────────────────────────
    // Compute the cover set NOW using only valid (non-failed) covers —
    // mirrors the filter used in selectLayout / applyTemplate so broken
    // images never occupy grid slots. Store in the ref so the existing
    // useEffect([selectedLayout]) applies them after the layout state commits
    // (same mechanism used by selectLayout in Step 3).
    const shuffled = [...validAvailable].sort(() => Math.random() - 0.5);
    pendingCoversRef.current = shuffled.slice(0, newLayout.maxCovers);

    // Prevent the aspect-ratio effect from overwriting the chosen layout.
    suppressLayoutResetRef.current = true;

    // ── Apply all state changes in one batch ─────────────────────────────
    setSelectedPreset(newPreset);
    setLayoutMode(newLayoutMode);
    setSelectedLayout(newLayout);
    // Background — image presets set backgroundImage from the bundled asset;
    // gradient presets clear it and set colors/direction as before.
    if (bg.image != null) {
      const uri = resolvePresetImageUri(bg.image);
      if (uri) {
        setBackgroundImage(uri);
        setBackgroundType("image");
        setBackgroundColors([]);
        setGradientDirection(bg.direction);
        setBackgroundPresetId(bg.id);
      } else {
        // Fallback: asset not resolvable on this platform — use a gradient instead
        const fallback = pick(BACKGROUND_PRESETS);
        setBackgroundColors(fallback.colors);
        setGradientDirection(fallback.direction);
        setBackgroundType("gradient");
        setBackgroundImage(null);
        setBackgroundPresetId(fallback.id);
      }
    } else {
      setBackgroundColors(bg.colors);
      setGradientDirection(bg.direction);
      setBackgroundType("gradient");
      setBackgroundImage(null);
      setBackgroundPresetId(bg.id);
    }
    setFramePreset(frame.style);
    setBorderWidth(frame.bw);
    setCoverBorderRadius(frame.radius);
    setBorderColor(frame.color);
    setBorderStyle("solid");
    const COVER_SIZES = [
      0.5, 0.6, 0.7, 0.8, 0.9, 1.0, 1.15, 1.25, 1.5,
    ] as const;
    setCoverSize(pick([...COVER_SIZES]));
    // Weighted toward the middle: 0.20–0.80 gives noticeable but not severe spacing
    const SPREAD_VALUES = [0.2, 0.25, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8] as const;
    setHGap(pick([...SPREAD_VALUES]));
    setVGap(pick([...SPREAD_VALUES]));
    setTitleSlot(newTitleSlot);
    setSubtitleSlot(newSubtitleSlot);
    setIconSlot(newIconSlot);
    setBackgroundImageFit("cover");
    setGridOffsetX(0);
    setGridOffsetY(0);
    setDrawingPaths([]);
    setShuffleKey((k) => k + 1);
  }, [availableCovers, titleSlot, subtitleSlot, iconSlot]);

  // ── Templates ─────────────────────────────────────────────────────────────
  // ── Step 7: Drawing ───────────────────────────────────────────────────────
  const [drawingPaths, setDrawingPaths] = useState<DrawingPath[]>([]);
  const clearDrawingPaths = useCallback(() => setDrawingPaths([]), []);
  const [previewCollageDims, setPreviewCollageDims] = useState<{
    width: number;
    height: number;
  } | null>(null);

  const getTemplateSnapshot = useCallback((): SocialTileTemplateSettings => {
    return {
      selectedPresetId: selectedPreset.id,
      backgroundColors,
      // Device-picked image URIs are not portable, so backgroundType is saved
      // as "image" only when backgroundPresetId is set (bundled asset preset).
      // In all other cases we fall back to "gradient".
      backgroundType: backgroundPresetId != null ? backgroundType : "gradient",
      gradientDirection,
      backgroundPresetId,
      backgroundImageFit,
      layoutMode,
      selectedLayout,
      hGap,
      vGap,
      gridOffsetX,
      gridOffsetY,
      coverSize,
      borderWidth,
      borderColor,
      borderStyle,
      scatteredOptions,
      scatteredCoverCount,
      shuffleKey,
      framePreset,
      coverBorderRadius,
      coverRotation,
      selectedCovers: [...selectedCovers],
      // Strip text — text is crop-specific and must not be overwritten by a template.
      titleSlot: { ...titleSlot, text: "" },
      subtitleSlot: { ...subtitleSlot, text: "" },
      // Reset custom image URI so the template stays portable.
      iconSlot: { ...iconSlot, imageUri: null },
      // Canvas objects are stored with normalised geometry in context, so text
      // and portable keyed images can be emitted alongside drawings unchanged.
      drawingPaths,
      snapshotCanvasDims: null,
      settingsVersion: 3,
    };
  }, [
    selectedPreset,
    backgroundColors,
    backgroundType,
    gradientDirection,
    backgroundPresetId,
    backgroundImageFit,
    layoutMode,
    selectedLayout,
    hGap,
    vGap,
    coverSize,
    borderWidth,
    borderColor,
    borderStyle,
    scatteredOptions,
    scatteredCoverCount,
    shuffleKey,
    framePreset,
    coverBorderRadius,
    coverRotation,
    titleSlot,
    subtitleSlot,
    iconSlot,
    drawingPaths,
    selectedCovers,
  ]);

  // ── Image cache ───────────────────────────────────────────────────────────
  const {
    cachedImages,
    downloadingImages,
    previewImageStates,
    handlePreviewImageLoad,
    downloadSelectedImages,
    fetchCoverMetadata,
  } = useImageCache();

  // Keep the ref in sync so randomizeSettings always reads the latest state.
  previewImageStatesRef.current = previewImageStates;

  // Download images whenever selected covers change
  useEffect(() => {
    if (selectedCovers.length > 0) {
      downloadSelectedImages(selectedCovers);
      // Authoritative server-measured dimensions, used for accurate "fit" framing.
      fetchCoverMetadata(selectedCovers);
    }
  }, [selectedCovers, downloadSelectedImages, fetchCoverMetadata]);

  // Remove covers whose downloads confirmed as failed and top up from the
  // remaining valid pool so the grid stays fully populated.
  useEffect(() => {
    const failedInSelection = selectedCovers.filter(
      (url) => previewImageStates.get(url)?.failed === true,
    );
    if (failedInSelection.length === 0) return;
    const survived = selectedCovers.filter(
      (url) => !previewImageStates.get(url)?.failed,
    );
    const survivedSet = new Set(survived);
    const needed = selectedLayout.maxCovers - survived.length;
    if (needed > 0) {
      const extras = availableCovers
        .filter(
          (url) =>
            !survivedSet.has(url) && !previewImageStates.get(url)?.failed,
        )
        .slice(0, needed);
      setCovers([...survived, ...extras]);
    } else {
      setCovers(survived);
    }
  }, [
    previewImageStates,
    selectedCovers,
    setCovers,
    availableCovers,
    selectedLayout.maxCovers,
  ]);

  // Set layout AND queue a cover top-up to be applied after the layout state
  // updates (so useCoverSelection re-runs with the correct maxCovers cap).
  const selectLayout = useCallback(
    (layout: Layout) => {
      const n = layout.maxCovers;
      // Compute desired covers now (using current state), store in ref
      const kept = selectedCovers
        .filter((url) => !previewImageStates.get(url)?.failed)
        .slice(0, n);
      const keptSet = new Set(kept);
      const extras = availableCovers
        .filter(
          (url) => !keptSet.has(url) && !previewImageStates.get(url)?.failed,
        )
        .slice(0, n - kept.length);
      pendingCoversRef.current = [...kept, ...extras];
      // Trigger the re-render; the useEffect above will apply the covers after
      setSelectedLayout(layout);
    },
    [selectedCovers, availableCovers, previewImageStates],
  );

  const applyTemplate = useCallback(
    (settings: SocialTileTemplateSettings) => {
      const preset =
        SOCIAL_MEDIA_PRESETS.find((p) => p.id === settings.selectedPresetId) ??
        DEFAULT_PRESET;

      // Rebuilt via the factory so legacy templates saved with larger grids are
      // clamped into the current range.
      const restoredLayout = makeLayout(
        settings.selectedLayout.cols,
        settings.selectedLayout.rows,
        settings.selectedLayout.aspectRatio,
      );

      // Target count differs per mode: scattered uses its own count, grid uses layout capacity.
      const targetCount =
        settings.layoutMode === "scattered"
          ? (settings.scatteredCoverCount ?? 9)
          : restoredLayout.maxCovers;

      let restoredCovers: string[] = [];

      // Restore the exact saved set, keeping only URLs still in the pool and not failed.
      if (settings.selectedCovers && settings.selectedCovers.length > 0) {
        const availableSet = new Set(availableCovers);
        restoredCovers = settings.selectedCovers.filter(
          (url) =>
            availableSet.has(url) && !previewImageStates.get(url)?.failed,
        );
      }

      // Top up from the pool when saved covers are insufficient (or absent for older templates).
      if (restoredCovers.length < targetCount) {
        const restoredSet = new Set(restoredCovers);
        const extras = availableCovers
          .filter(
            (url) =>
              !restoredSet.has(url) && !previewImageStates.get(url)?.failed,
          )
          .slice(0, targetCount - restoredCovers.length);
        restoredCovers = [...restoredCovers, ...extras];
      }

      pendingCoversRef.current = restoredCovers;

      // Prevent the aspect-ratio effect from overwriting the chosen layout.
      suppressLayoutResetRef.current = true;

      setSelectedPreset(preset);
      // Restore background: if the template has a preset ID, look it up and
      // re-resolve the asset URI (works for both gradient and image presets).
      // Device-picked images cannot be restored and fall back to gradient.
      const bgPreset = ALL_BACKGROUND_PRESETS.find(
        (p) => p.id === settings.backgroundPresetId,
      );
      if (bgPreset?.image != null) {
        const uri = resolvePresetImageUri(bgPreset.image);
        if (uri) {
          setBackgroundImage(uri);
          setBackgroundType("image");
          setBackgroundColors(settings.backgroundColors);
          setGradientDirection(settings.gradientDirection);
          setBackgroundPresetId(bgPreset.id);
        } else {
          // Asset not resolvable (e.g. on web) — fall back to saved colors
          setBackgroundColors(settings.backgroundColors);
          setBackgroundType("gradient");
          setGradientDirection(settings.gradientDirection);
          setBackgroundImage(null);
          setBackgroundPresetId(null);
        }
      } else {
        setBackgroundColors(settings.backgroundColors);
        setBackgroundType("gradient");
        setGradientDirection(settings.gradientDirection);
        setBackgroundImage(null);
        setBackgroundPresetId(bgPreset?.id ?? null);
      }
      setBackgroundImageFit(settings.backgroundImageFit ?? "cover");
      setLayoutMode(settings.layoutMode);
      setSelectedLayout(restoredLayout);
      setHGap(settings.hGap ?? 0);
      setVGap(settings.vGap ?? 0);
      setGridOffsetX(settings.gridOffsetX ?? 0);
      setGridOffsetY(settings.gridOffsetY ?? 0);
      setCoverSize(settings.coverSize);
      setBorderWidth(settings.borderWidth);
      setBorderColor(settings.borderColor);
      setBorderStyle(settings.borderStyle);
      setScatteredOptions(settings.scatteredOptions);
      if (settings.scatteredCoverCount !== undefined)
        setScatteredCoverCount(settings.scatteredCoverCount);
      if (settings.shuffleKey !== undefined) setShuffleKey(settings.shuffleKey);
      setFramePreset(settings.framePreset);
      setCoverBorderRadius(settings.coverBorderRadius);
      setCoverRotation(settings.coverRotation ?? 0);
      // Merge saved slot settings onto the current slot, preserving the
      // existing text so crop-specific values are never overwritten.
      setTitleSlot((prev) => ({ ...settings.titleSlot, text: prev.text }));
      setSubtitleSlot((prev) => ({
        ...settings.subtitleSlot,
        text: prev.text,
      }));
      setIconSlot(settings.iconSlot);

      // Paths are stored as normalised 0-1 coords in context; each step
      // denormalises to its own canvas at render time.
      const rawPaths = settings.drawingPaths ?? [];
      if (rawPaths.length === 0) {
        setDrawingPaths([]);
      } else if (
        settings.settingsVersion === 2 ||
        settings.settingsVersion === 3
      ) {
        // v2/v3: already normalised — store directly.
        setDrawingPaths(rawPaths);
      } else if (settings.snapshotCanvasDims) {
        // Legacy with known save-time dims → normalise to 0-1 for storage.
        const { width: snapW, height: snapH } = settings.snapshotCanvasDims;
        setDrawingPaths(normaliseDrawingPaths(rawPaths, snapW, snapH));
      } else {
        // Legacy, unknown dims → cannot safely scale, discard.
        setDrawingPaths([]);
      }
    },
    [selectedCovers, availableCovers, previewImageStates],
  );

  // ─────────────────────────────────────────────────────────────────────────

  // Auto-apply the crop's saved tile template once covers are available.
  const hasAppliedCropTemplateRef = useRef(false);
  useEffect(() => {
    if (hasAppliedCropTemplateRef.current) return;
    const template = cropCtx.crop?.tileTemplate ?? paramCrop?.tileTemplate;
    if (!template || availableCovers.length === 0) return;
    hasAppliedCropTemplateRef.current = true;
    applyTemplate(template as unknown as SocialTileTemplateSettings);
  }, [
    availableCovers,
    cropCtx.crop?.tileTemplate,
    paramCrop?.tileTemplate,
    applyTemplate,
  ]);

  // ─────────────────────────────────────────────────────────────────────────

  const value: SocialTileContextType = {
    // Navigation
    currentStep,
    totalSteps: TOTAL_STEPS,
    goToStep,
    nextStep,
    prevStep,

    // Crop / books
    crop,
    books,

    // Step 1
    selectedPreset,
    setSelectedPreset,

    // Step 2
    backgroundColors,
    setBackgroundColors,
    backgroundType,
    setBackgroundType,
    gradientDirection,
    setGradientDirection,
    backgroundImage,
    setBackgroundImage,
    backgroundPresetId,
    setBackgroundPresetId,
    backgroundImageFit,
    setBackgroundImageFit,

    // Step 3
    availableCovers,
    selectedCovers,
    toggleCover,
    deselectAll,
    layoutMode,
    setLayoutMode,
    selectedLayout,
    setSelectedLayout,
    selectLayout,
    shuffleCovers,
    coverShuffleKey,
    bumpCoverShuffle,
    hGap,
    setHGap,
    vGap,
    setVGap,
    gridOffsetX,
    setGridOffsetX,
    gridOffsetY,
    setGridOffsetY,

    // Step 4
    coverSize,
    setCoverSize,
    borderWidth,
    setBorderWidth,
    borderColor,
    setBorderColor,
    borderStyle,
    setBorderStyle,
    scatteredOptions,
    setScatteredOptions,
    scatteredCoverCount,
    setScatteredCoverCount,
    shuffleKey,
    bumpShuffle,
    selectRandom,
    framePreset,
    setFramePreset,
    coverBorderRadius,
    setCoverBorderRadius,
    coverRotation,
    setCoverRotation,

    // Step 5
    titleSlot,
    setTitleSlot,
    subtitleSlot,
    setSubtitleSlot,
    iconSlot,
    setIconSlot,
    computeTextLabels,

    // Randomize
    randomizeSettings,

    // Templates
    getTemplateSnapshot,
    applyTemplate,

    // Step 7
    drawingPaths,
    setDrawingPaths,
    clearDrawingPaths,
    previewCollageDims,
    setPreviewCollageDims,

    // Image cache
    cachedImages,
    downloadingImages,
    previewImageStates,
    handlePreviewImageLoad,
  };

  return (
    <SocialTileCtx.Provider value={value}>{children}</SocialTileCtx.Provider>
  );
};

// ─── Hook ─────────────────────────────────────────────────────────────────────

export const useSocialTile = (): SocialTileContextType => {
  const ctx = useContext(SocialTileCtx);
  if (!ctx) {
    throw new Error("useSocialTile must be used within a SocialTileProvider");
  }
  return ctx;
};
