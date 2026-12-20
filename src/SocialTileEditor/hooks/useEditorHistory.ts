import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSocialTile } from "../../SocialTileScreen/context/SocialTileContext";
import { SocialTileTemplateSettings } from "../../SocialTileScreen/utils/textTileUtils";

const DEBOUNCE_MS = 400;
const MAX_ENTRIES = 50;

interface HistoryEntry {
  settings: SocialTileTemplateSettings;
  /** Device-picked background images are not part of a template snapshot. */
  backgroundImage: string | null;
  backgroundType: "gradient" | "image";
  backgroundPresetId: string | null;
  key: string;
}

/**
 * Undo / redo over the whole tile, plus unsaved-change tracking.
 *
 * Entries are template snapshots; a burst of changes (a slider drag, a
 * template load that settles over several renders) collapses into one entry.
 * Changes that happen before the user first touches the editor (crop template
 * auto-load, cover top-ups) move the baseline instead of creating history.
 */
export function useEditorHistory() {
  const {
    getTemplateSnapshot,
    applyTemplate,
    gridOffsetX,
    gridOffsetY,
    backgroundImage,
    backgroundType,
    backgroundPresetId,
    setBackgroundImage,
    setBackgroundType,
    setBackgroundPresetId,
    availableCovers,
  } = useSocialTile();

  /** Snapshot with live grid offsets (the context snapshot can lag on those). */
  const snapshot = useMemo<SocialTileTemplateSettings>(
    () => ({ ...getTemplateSnapshot(), gridOffsetX, gridOffsetY }),
    [getTemplateSnapshot, gridOffsetX, gridOffsetY],
  );

  const entry = useMemo<HistoryEntry>(() => {
    const deviceImage = backgroundPresetId == null ? backgroundImage : null;
    return {
      settings: snapshot,
      backgroundImage,
      backgroundType,
      backgroundPresetId,
      key: JSON.stringify([snapshot, deviceImage, backgroundType]),
    };
  }, [snapshot, backgroundImage, backgroundType, backgroundPresetId]);

  const currentRef = useRef<HistoryEntry | null>(null);
  const savedKeyRef = useRef<string | null>(null);
  const pastRef = useRef<HistoryEntry[]>([]);
  const futureRef = useRef<HistoryEntry[]>([]);
  const applyingRef = useRef(false);
  const interactedRef = useRef(false);
  const latestRef = useRef(entry);
  latestRef.current = entry;

  const [counts, setCounts] = useState({ past: 0, future: 0 });
  const sync = useCallback(() => {
    setCounts({
      past: pastRef.current.length,
      future: futureRef.current.length,
    });
  }, []);

  /** True when the tile differs from what was loaded or last saved. */
  const isDirty = useCallback(
    () =>
      interactedRef.current &&
      savedKeyRef.current !== null &&
      latestRef.current.key !== savedKeyRef.current,
    [],
  );

  const hasCovers = availableCovers.length > 0;

  useEffect(() => {
    const timer = setTimeout(() => {
      const next = latestRef.current;
      const current = currentRef.current;

      if (applyingRef.current) {
        applyingRef.current = false;
        currentRef.current = next;
        sync();
        return;
      }
      if (current === null || !interactedRef.current || !hasCovers) {
        // Still loading / untouched: this state is the baseline.
        currentRef.current = next;
        savedKeyRef.current = next.key;
        sync();
        return;
      }
      if (current.key === next.key) return;

      pastRef.current = [...pastRef.current, current].slice(-MAX_ENTRIES);
      futureRef.current = [];
      currentRef.current = next;
      sync();
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [entry.key, hasCovers, sync]);

  const restore = useCallback(
    (target: HistoryEntry) => {
      applyingRef.current = true;
      applyTemplate(target.settings);
      if (target.backgroundType === "image" && target.backgroundPresetId == null) {
        setBackgroundImage(target.backgroundImage);
        setBackgroundType("image");
        setBackgroundPresetId(null);
      }
    },
    [applyTemplate, setBackgroundImage, setBackgroundType, setBackgroundPresetId],
  );

  /** Commits any change still inside the debounce window before stepping. */
  const flush = useCallback(() => {
    const next = latestRef.current;
    const current = currentRef.current;
    if (!current || applyingRef.current || current.key === next.key) return;
    pastRef.current = [...pastRef.current, current].slice(-MAX_ENTRIES);
    futureRef.current = [];
    currentRef.current = next;
  }, []);

  const undo = useCallback(() => {
    flush();
    const current = currentRef.current;
    const target = pastRef.current[pastRef.current.length - 1];
    if (!current || !target) return;
    pastRef.current = pastRef.current.slice(0, -1);
    futureRef.current = [current, ...futureRef.current];
    currentRef.current = target;
    restore(target);
    sync();
  }, [flush, restore, sync]);

  const redo = useCallback(() => {
    const current = currentRef.current;
    const target = futureRef.current[0];
    if (!current || !target) return;
    futureRef.current = futureRef.current.slice(1);
    pastRef.current = [...pastRef.current, current];
    currentRef.current = target;
    restore(target);
    sync();
  }, [restore, sync]);

  /** Call on the first (and every) user touch inside the editor. */
  const markInteracted = useCallback(() => {
    interactedRef.current = true;
  }, []);

  /** Call after a successful save: the current state becomes the clean one. */
  const markSaved = useCallback(() => {
    currentRef.current = latestRef.current;
    savedKeyRef.current = latestRef.current.key;
    sync();
  }, [sync]);

  return {
    snapshot,
    undo,
    redo,
    canUndo: counts.past > 0,
    canRedo: counts.future > 0,
    isDirty,
    markInteracted,
    markSaved,
  };
}
