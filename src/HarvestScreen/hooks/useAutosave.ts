import { useEffect, useRef, useCallback, useState } from "react";

interface UseAutosaveOptions {
  onSave: () => Promise<void>;
  delay?: number; // Debounce delay in milliseconds
  enabled?: boolean; // Whether autosave is enabled
}

interface AutosaveStatus {
  isSaving: boolean;
  lastSaved: Date | null;
  hasPendingChanges: boolean;
}

export const useAutosave = (
  hasChanges: boolean,
  options: UseAutosaveOptions
): AutosaveStatus => {
  const { onSave, delay = 2000, enabled = true } = options;
  
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  
  // Use state instead of refs so components re-render when these change
  const [isSaving, setIsSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [hasPendingChanges, setHasPendingChanges] = useState(false);

  // Keep a ref to isSaving so debouncedSave always reads the current value
  // rather than the stale value captured in its useCallback closure.
  const isSavingRef = useRef(false);
  const setIsSavingBoth = (value: boolean) => {
    isSavingRef.current = value;
    setIsSaving(value);
  };

  // Clear any existing timeout
  const clearSaveTimeout = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  }, []);

  // Debounced save function
  const debouncedSave = useCallback(async () => {
    // Use the ref for the guard so we always read the live value, not a stale
    // closure over the `isSaving` state variable.
    if (isSavingRef.current || !enabled) return;

    try {
      setIsSavingBoth(true);
      setHasPendingChanges(false);
      
      await onSave();
      
      setLastSaved(new Date());
    } catch (error: any) {
      // Silently handle transaction conflicts - these are expected during sync operations
      const isTransactionConflict = 
        error?.message === "TRANSACTION_ACTIVE" ||
        error?.message === "NESTED_TRANSACTION" ||
        error?.message?.includes("transaction within a transaction");
      
      if (isTransactionConflict) {
        console.log(
          '[useAutosave] ⚠ Transaction conflict during autosave - will retry on next cycle',
        );
        // Keep pending changes flag true so next autosave cycle will retry
        setHasPendingChanges(true);
      } else {
        // Log other errors but still handle gracefully
        console.error('[useAutosave] Autosave failed:', error);
        // On failure, mark as having pending changes again
        setHasPendingChanges(true);
      }
    } finally {
      setIsSavingBoth(false);
    }
  }, [onSave, enabled]);

  // Effect to handle changes and trigger debounced save
  useEffect(() => {
    if (!hasChanges || !enabled) {
      clearSaveTimeout();
      setHasPendingChanges(false);
      return;
    }

    // Mark as having pending changes
    setHasPendingChanges(true);
    
    // Clear any existing timeout
    clearSaveTimeout();

    // Set new timeout for debounced save
    timeoutRef.current = setTimeout(() => {
      debouncedSave();
    }, delay);

    // Cleanup function
    return () => {
      clearSaveTimeout();
    };
  }, [hasChanges, delay, enabled, clearSaveTimeout, debouncedSave]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      clearSaveTimeout();
    };
  }, [clearSaveTimeout]);

  return {
    isSaving,
    lastSaved,
    hasPendingChanges,
  };
};
