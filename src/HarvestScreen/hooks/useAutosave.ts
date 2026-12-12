import { useEffect, useRef } from "react";

interface UseAutosaveOptions {
  /** Bumped on every edit; each bump restarts the debounce. */
  changeVersion: number;
  /** True while there is something to save. */
  hasChanges: boolean;
  onSave: () => Promise<void>;
  /** Quiet period after the last edit before saving (ms). */
  delay?: number;
  /**
   * Upper bound on how long edits can stay unsaved while the user keeps
   * editing (ms). Without it a continuous stream of edits would never save.
   */
  maxWait?: number;
  enabled?: boolean;
}

const isTransactionConflict = (error: any) =>
  error?.message === "TRANSACTION_ACTIVE" ||
  error?.message === "NESTED_TRANSACTION" ||
  error?.message?.includes("transaction within a transaction");

/**
 * Trailing-debounce autosave.
 *
 * - Saves `delay` ms after the most recent edit (each `changeVersion` bump
 *   restarts the timer), but never later than `maxWait` ms after the first
 *   unsaved edit.
 * - Never runs two saves at once. If edits land while a save is in flight,
 *   another save is scheduled when it finishes.
 * - Holds no React state, so it never re-renders the component that owns it.
 */
export const useAutosave = ({
  changeVersion,
  hasChanges,
  onSave,
  delay = 2000,
  maxWait = 15000,
  enabled = true,
}: UseAutosaveOptions): void => {
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const firstPendingAtRef = useRef<number | null>(null);
  const isSavingRef = useRef(false);

  // Latest values for use inside async callbacks.
  const onSaveRef = useRef(onSave);
  onSaveRef.current = onSave;
  const versionRef = useRef(changeVersion);
  versionRef.current = changeVersion;
  const pendingRef = useRef(hasChanges && enabled);
  pendingRef.current = hasChanges && enabled;

  const clearTimer = () => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  };

  const scheduleRef = useRef<(wait: number) => void>(() => {});
  scheduleRef.current = (wait: number) => {
    clearTimer();
    timeoutRef.current = setTimeout(() => {
      timeoutRef.current = null;
      void runSave();
    }, Math.max(0, wait));
  };

  const runSave = async () => {
    // A save is already running; its completion handler reschedules if the
    // version moved on in the meantime.
    if (isSavingRef.current || !pendingRef.current) return;

    const versionAtStart = versionRef.current;
    isSavingRef.current = true;
    let failed = false;
    try {
      await onSaveRef.current();
    } catch (error: any) {
      failed = true;
      if (isTransactionConflict(error)) {
        console.log(
          "[useAutosave] ⚠ Transaction conflict during autosave - will retry on next cycle",
        );
      } else {
        console.error("[useAutosave] Autosave failed:", error);
      }
    } finally {
      isSavingRef.current = false;
      firstPendingAtRef.current = null;
      // Retry after a failure, or save again if edits arrived mid-save.
      if (
        pendingRef.current &&
        (failed || versionRef.current !== versionAtStart)
      ) {
        firstPendingAtRef.current = Date.now();
        scheduleRef.current(delay);
      }
    }
  };

  useEffect(() => {
    if (!hasChanges || !enabled) {
      clearTimer();
      firstPendingAtRef.current = null;
      return;
    }
    const now = Date.now();
    if (firstPendingAtRef.current === null) firstPendingAtRef.current = now;
    const untilMaxWait = maxWait - (now - firstPendingAtRef.current);
    scheduleRef.current(Math.min(delay, untilMaxWait));
    // Deliberately no cleanup here: re-running this effect reschedules via
    // scheduleRef (which clears the old timer). Unmount cleanup is below.
  }, [changeVersion, hasChanges, enabled, delay, maxWait]);

  useEffect(() => clearTimer, []);
};
