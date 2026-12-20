import React from "react";
import Button from "../components/Button";
import SelectionBar, {
  SelectionBarAction,
  SelectionBarDivider,
} from "../components/SelectionBar";

interface GardenSelectionBarProps {
  visible: boolean;
  selectedCount: number;
  onClear: () => void;
  onMove: () => void;
  onMerge: () => void;
  onDelete: () => void;
  /** Reports the space the bar takes from the bottom of the screen (0 when hidden). */
  onHeightChange?: (height: number) => void;
}

const MERGE_HINT = "Select 2 or more crops to merge";

/** Bulk actions for the crops selected on the Garden screen. */
const GardenSelectionBar: React.FC<GardenSelectionBarProps> = ({
  visible,
  selectedCount,
  onClear,
  onMove,
  onMerge,
  onDelete,
  onHeightChange,
}) => {
  const crops = `${selectedCount} ${selectedCount === 1 ? "crop" : "crops"}`;
  const canMerge = selectedCount >= 2;

  const wideActions = (
    <>
      <Button
        label="Move"
        icon="swap-horizontal-outline"
        size="sm"
        variant="ghost"
        onPress={onMove}
        accessibilityLabel={`Move or copy ${crops}`}
      />
      <Button
        label="Merge"
        icon="git-merge-outline"
        size="sm"
        variant="ghost"
        disabled={!canMerge}
        onPress={onMerge}
        accessibilityLabel={`Merge ${crops}`}
        accessibilityHint={canMerge ? undefined : MERGE_HINT}
      />
      <SelectionBarDivider />
      <Button
        label={`Delete ${selectedCount}`}
        icon="trash-outline"
        size="sm"
        variant="destructive"
        onPress={onDelete}
        accessibilityLabel={`Delete ${crops}`}
      />
    </>
  );

  const narrowActions = (
    <>
      <SelectionBarAction
        icon="swap-horizontal-outline"
        caption="Move"
        onPress={onMove}
        accessibilityLabel={`Move or copy ${crops}`}
      />
      <SelectionBarAction
        icon="git-merge-outline"
        caption="Merge"
        disabled={!canMerge}
        onPress={onMerge}
        accessibilityLabel={`Merge ${crops}`}
        accessibilityHint={canMerge ? undefined : MERGE_HINT}
      />
      <SelectionBarAction
        icon="trash-outline"
        caption="Delete"
        destructive
        onPress={onDelete}
        accessibilityLabel={`Delete ${crops}`}
      />
    </>
  );

  return (
    <SelectionBar
      visible={visible}
      selectedCount={selectedCount}
      onClearSelection={onClear}
      wideActions={wideActions}
      narrowActions={narrowActions}
      onHeightChange={onHeightChange}
    />
  );
};

export default GardenSelectionBar;
