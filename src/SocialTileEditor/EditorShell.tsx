import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  LayoutChangeEvent,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { StackNavigationProp } from "@react-navigation/stack";
import { IconButton } from "../components/Button";
import { useTheme } from "../context/ThemeContext";
import { mixColour } from "../components/ui/controlTokens";
import { guideDocUrl } from "../config/links";
import { SPACING, TYPOGRAPHY } from "../SocialTileScreen/DesignSystem";
import { useSocialTile } from "../SocialTileScreen/context/SocialTileContext";
import { ConfirmationDialog } from "../SocialTileScreen/ui";
import EditorTopBar from "./components/EditorTopBar";
import ModeDock, { EDITOR_MODES, EditorMode } from "./components/ModeDock";
import TileCanvas, { ASPECT_MAP, fitCanvas } from "./components/TileCanvas";
import CanvasPanel from "./panels/CanvasPanel";
import CoversPanel from "./panels/CoversPanel";
import FramePanel from "./panels/FramePanel";
import DrawPanel from "./panels/DrawPanel";
import TemplatesPanel from "./panels/TemplatesPanel";
import { useDrawTools } from "./hooks/useDrawTools";
import { useEditorHistory } from "./hooks/useEditorHistory";
import { useTileExport } from "./hooks/useTileExport";

const WIDE_BREAKPOINT = 900;
const SIDE_PANEL_WIDTH = 360;
const PANEL_HEADER_HEIGHT = 44;
/** Pause on the "Saved" state before returning to the previous screen. */
const SAVED_RETURN_DELAY = 900;

const nextFrames = () =>
  new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
  );

interface EditorShellProps {
  cropName?: string;
}

const EditorShell: React.FC<EditorShellProps> = ({ cropName }) => {
  const { colours } = useTheme();
  const navigation = useNavigation<StackNavigationProp<any>>();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const wide = windowWidth >= WIDE_BREAKPOINT;
  const { selectedPreset, randomizeSettings } = useSocialTile();

  const [mode, setMode] = useState<EditorMode>("canvas");
  const [panelCollapsed, setPanelCollapsed] = useState(false);

  // ── Canvas sizing: measured, never estimated ──────────────────────────────
  const [stage, setStage] = useState({ width: 0, height: 0 });
  const onStageLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setStage((prev) =>
      prev.width === width && prev.height === height ? prev : { width, height },
    );
  }, []);
  const canvas = useMemo(
    () => fitCanvas(stage, ASPECT_MAP[selectedPreset.aspectRatio] ?? 1),
    [stage, selectedPreset.aspectRatio],
  );

  const canvasRef = useRef<View>(null);
  const draw = useDrawTools(canvas.width, canvas.height);
  const history = useEditorHistory();

  // ── Leaving the screen ────────────────────────────────────────────────────
  const allowLeaveRef = useRef(false);
  const [pendingLeave, setPendingLeave] = useState<any | null>(null);

  useEffect(
    () =>
      navigation.addListener("beforeRemove", (event) => {
        if (allowLeaveRef.current || !history.isDirty()) return;
        event.preventDefault();
        setPendingLeave(event.data.action);
      }),
    [navigation, history.isDirty],
  );

  const close = useCallback(() => navigation.goBack(), [navigation]);

  // ── Save / share ──────────────────────────────────────────────────────────
  const setSelectedId = draw.setSelectedId;
  const prepareCapture = useCallback(async () => {
    setSelectedId(null);
    await nextFrames();
  }, [setSelectedId]);

  const returnTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (returnTimer.current) clearTimeout(returnTimer.current);
    },
    [],
  );

  const markSaved = history.markSaved;
  const onSaved = useCallback(() => {
    markSaved();
    allowLeaveRef.current = true;
    returnTimer.current = setTimeout(
      () => navigation.goBack(),
      SAVED_RETURN_DELAY,
    );
  }, [markSaved, navigation]);

  const tileExport = useTileExport({
    canvasRef,
    snapshot: history.snapshot,
    prepareCapture,
    onSaved,
  });

  // ── Modes ─────────────────────────────────────────────────────────────────
  const selectMode = useCallback(
    (next: EditorMode) => {
      if (next === mode) {
        // Tapping the active mode toggles the panel on narrow screens.
        if (!wide) setPanelCollapsed((collapsed) => !collapsed);
        return;
      }
      if (mode === "draw") setSelectedId(null);
      setMode(next);
      setPanelCollapsed(false);
    },
    [mode, wide, setSelectedId],
  );

  const openHelp = useCallback(() => {
    const url = guideDocUrl("harvesting/social-tiles");
    if (Platform.OS === "web") {
      window.open(url, "_blank", "noopener,noreferrer");
      return;
    }
    void Linking.openURL(url).catch((error) =>
      console.warn("[SocialTileEditor] Failed to open help:", error),
    );
  }, []);

  // ── Keyboard shortcuts (web) ──────────────────────────────────────────────
  const shortcuts = useRef({ history, draw, mode });
  shortcuts.current = { history, draw, mode };

  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing =
        !!target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable);
      if (typing) return;

      const current = shortcuts.current;
      const key = event.key.toLowerCase();
      if ((event.ctrlKey || event.metaKey) && key === "z") {
        event.preventDefault();
        if (event.shiftKey) current.history.redo();
        else current.history.undo();
      } else if ((event.ctrlKey || event.metaKey) && key === "y") {
        event.preventDefault();
        current.history.redo();
      } else if (
        (key === "delete" || key === "backspace") &&
        current.mode === "draw" &&
        current.draw.selectedId
      ) {
        event.preventDefault();
        current.history.markInteracted();
        current.draw.deleteSelected();
      } else if (key === "escape" && current.draw.selectedId) {
        current.draw.setSelectedId(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // ── Panel ─────────────────────────────────────────────────────────────────
  const hairline = mixColour(colours.border, 45, colours.border);
  const modeLabel = EDITOR_MODES.find((m) => m.id === mode)?.label ?? "";

  const panelBody =
    mode === "canvas" ? (
      <CanvasPanel />
    ) : mode === "covers" ? (
      <CoversPanel />
    ) : mode === "frame" ? (
      <FramePanel />
    ) : mode === "draw" ? (
      <DrawPanel draw={draw} />
    ) : (
      <TemplatesPanel snapshot={history.snapshot} />
    );

  const panelScroll = (
    <ScrollView
      // Each mode starts at the top of its own panel.
      key={mode}
      style={styles.flex}
      contentContainerStyle={styles.panelContent}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      {panelBody}
    </ScrollView>
  );

  const canvasView = (
    <TileCanvas
      mode={mode}
      width={canvas.width}
      height={canvas.height}
      onStageLayout={onStageLayout}
      canvasRef={canvasRef}
      draw={draw}
    />
  );

  const markInteracted = history.markInteracted;

  return (
    <SafeAreaView
      style={[styles.root, { backgroundColor: colours.panelBackground }]}
      edges={["top", "left", "right", "bottom"]}
    >
      <View
        style={styles.flex}
        onStartShouldSetResponderCapture={() => {
          markInteracted();
          return false;
        }}
      >
        <EditorTopBar
          cropName={cropName}
          wide={wide}
          canUndo={history.canUndo}
          canRedo={history.canRedo}
          onUndo={history.undo}
          onRedo={history.redo}
          onClose={close}
          onShare={tileExport.share}
          onSurprise={randomizeSettings}
          onHelp={openHelp}
          onSave={tileExport.save}
          isSaving={tileExport.isSaving}
          isSharing={tileExport.isSharing}
          saved={tileExport.saved}
        />

        {wide ? (
          <View style={styles.wideBody}>
            <ModeDock mode={mode} onSelect={selectMode} orientation="vertical" />
            {canvasView}
            <View
              style={[
                styles.sidePanel,
                {
                  backgroundColor: colours.panelBackground,
                  borderLeftColor: hairline,
                },
              ]}
            >
              {panelScroll}
            </View>
          </View>
        ) : (
          <>
            {canvasView}
            <View
              style={[
                styles.bottomPanel,
                {
                  height: panelCollapsed
                    ? PANEL_HEADER_HEIGHT
                    : Math.max(240, Math.round(windowHeight * 0.42)),
                  backgroundColor: colours.panelBackground,
                  borderTopColor: hairline,
                },
              ]}
            >
              <View style={styles.panelHeader}>
                <Text style={[styles.panelTitle, { color: colours.text }]}>
                  {modeLabel}
                </Text>
                <IconButton
                  icon={panelCollapsed ? "chevron-up" : "chevron-down"}
                  accessibilityLabel={
                    panelCollapsed ? "Show controls" : "Hide controls"
                  }
                  variant="ghost"
                  size="sm"
                  iconColour={colours.textSecondary}
                  onPress={() => setPanelCollapsed((collapsed) => !collapsed)}
                />
              </View>
              {!panelCollapsed && panelScroll}
            </View>
            <ModeDock
              mode={mode}
              onSelect={selectMode}
              orientation="horizontal"
            />
          </>
        )}
      </View>

      <ConfirmationDialog
        visible={pendingLeave !== null}
        title="Discard changes?"
        message="This tile has changes that have not been saved to the crop."
        confirmLabel="Discard"
        onConfirm={() => {
          allowLeaveRef.current = true;
          if (pendingLeave) navigation.dispatch(pendingLeave);
        }}
        onCancel={() => setPendingLeave(null)}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  wideBody: { flex: 1, flexDirection: "row" },
  sidePanel: { width: SIDE_PANEL_WIDTH, borderLeftWidth: 1 },
  bottomPanel: { borderTopWidth: 1 },
  panelHeader: {
    height: PANEL_HEADER_HEIGHT,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingLeft: SPACING.lg,
    paddingRight: SPACING.sm,
  },
  panelTitle: {
    fontSize: TYPOGRAPHY.subsectionTitle.fontSize,
    fontWeight: "700",
  },
  panelContent: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.xxl,
  },
});

export default EditorShell;
