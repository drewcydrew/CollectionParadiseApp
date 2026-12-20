import React from "react";
import { View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../context/ThemeContext";
import Button, { IconButton } from "../../components/Button";
import SelectionBar, {
  SelectionBarAction,
  SelectionBarDivider,
} from "../../components/SelectionBar";
import SelectionMenu, {
  SelectionMenuItem,
  isAnySelectionMenuOpen,
  useMenuAnchor,
} from "./SelectionMenu";

interface HarvestSelectionBarProps {
  /** Show the bar (a selection exists, or a selection action is still running). */
  visible: boolean;
  selectedCount: number;
  /** Items for the "More" menu (shared with the header's Select menu). */
  selectionMenuItems: SelectionMenuItem[];
  isLoadingMetadata: boolean;
  isLoadingItemHistory: boolean;
  isLoadingTitleHistory: boolean;
  isLoadingAuthorHistory: boolean;
  onClearSelection: () => void;
  onGetMetadata: () => void;
  onGetItemHistory: () => void;
  onGetTitleHistory: () => void;
  onGetAuthorHistory: () => void;
  onCreateCrop: () => void;
  onDelete: () => void;
  /** Reports the space the bar takes from the bottom of the screen (0 when hidden). */
  onHeightChange?: (height: number) => void;
}

/**
 * Contextual action bar for the current book selection. All bulk actions
 * live here; the floating panel itself is the shared SelectionBar.
 */
const HarvestSelectionBar: React.FC<HarvestSelectionBarProps> = ({
  visible,
  selectedCount,
  selectionMenuItems,
  isLoadingMetadata,
  isLoadingItemHistory,
  isLoadingTitleHistory,
  isLoadingAuthorHistory,
  onClearSelection,
  onGetMetadata,
  onGetItemHistory,
  onGetTitleHistory,
  onGetAuthorHistory,
  onCreateCrop,
  onDelete,
  onHeightChange,
}) => {
  const { colours } = useTheme();
  const historyMenu = useMenuAnchor();
  const moreMenu = useMenuAnchor();

  const isLoadingHistory =
    isLoadingItemHistory || isLoadingTitleHistory || isLoadingAuthorHistory;
  const noSelection = selectedCount === 0;

  const historyItems: SelectionMenuItem[] = [
    {
      key: "item-history",
      label: "Item history",
      hint: "Checkouts for these exact copies",
      icon: "time-outline",
      loading: isLoadingItemHistory,
      disabled: noSelection || isLoadingHistory,
      onPress: onGetItemHistory,
    },
    {
      key: "title-history",
      label: "Title history",
      hint: "Checkouts for every copy of these titles",
      icon: "book-outline",
      loading: isLoadingTitleHistory,
      disabled: noSelection || isLoadingHistory,
      onPress: onGetTitleHistory,
    },
    {
      key: "author-history",
      label: "Author history",
      hint: "Checkouts for everything by these authors",
      icon: "person-outline",
      loading: isLoadingAuthorHistory,
      disabled: noSelection || isLoadingHistory,
      onPress: onGetAuthorHistory,
    },
  ];

  const wideActions = (
    <>
      <Button
        label="Metadata"
        icon="library-outline"
        size="sm"
        variant="ghost"
        loading={isLoadingMetadata}
        disabled={noSelection}
        onPress={onGetMetadata}
        accessibilityLabel={`Get metadata for ${selectedCount} books`}
      />
      <View ref={historyMenu.anchorRef} collapsable={false}>
        <Button
          label="History"
          icon="time-outline"
          size="sm"
          variant="ghost"
          loading={isLoadingHistory}
          disabled={noSelection}
          onPress={historyMenu.show}
          accessibilityLabel="Load checkout history"
        >
          <Ionicons name="chevron-down" size={12} color={colours.primary} />
        </Button>
      </View>
      <Button
        label="New crop"
        icon="add-circle-outline"
        size="sm"
        variant="ghost"
        disabled={noSelection}
        onPress={onCreateCrop}
        accessibilityLabel={`Create a new crop from ${selectedCount} books`}
      />
      <View ref={moreMenu.anchorRef} collapsable={false}>
        <IconButton
          icon="ellipsis-horizontal"
          size="sm"
          variant="ghost"
          iconColour={colours.text}
          accessibilityLabel="More selection options"
          onPress={moreMenu.show}
        />
      </View>
      <SelectionBarDivider />
      <Button
        label={`Delete ${selectedCount}`}
        icon="trash-outline"
        size="sm"
        variant="destructive"
        disabled={noSelection}
        onPress={onDelete}
        accessibilityLabel={`Delete ${selectedCount} selected books`}
      />
    </>
  );

  const narrowActions = (
    <>
      <SelectionBarAction
        icon="library-outline"
        caption="Metadata"
        loading={isLoadingMetadata}
        disabled={noSelection}
        onPress={onGetMetadata}
      />
      <View ref={historyMenu.anchorRef} collapsable={false}>
        <SelectionBarAction
          icon="time-outline"
          caption="History"
          loading={isLoadingHistory}
          disabled={noSelection}
          onPress={historyMenu.show}
        />
      </View>
      <SelectionBarAction
        icon="add-circle-outline"
        caption="New"
        disabled={noSelection}
        onPress={onCreateCrop}
      />
      <View ref={moreMenu.anchorRef} collapsable={false}>
        <SelectionBarAction
          icon="ellipsis-horizontal"
          caption="More"
          onPress={moreMenu.show}
        />
      </View>
      <SelectionBarAction
        icon="trash-outline"
        caption="Delete"
        destructive
        disabled={noSelection}
        onPress={onDelete}
      />
    </>
  );

  return (
    <SelectionBar
      visible={visible}
      selectedCount={selectedCount}
      countLabel={visible && noSelection ? "Working…" : undefined}
      onClearSelection={onClearSelection}
      wideActions={wideActions}
      narrowActions={narrowActions}
      onHeightChange={onHeightChange}
      shouldIgnoreEscape={isAnySelectionMenuOpen}
    >
      <SelectionMenu
        visible={historyMenu.open}
        title="Load checkout history"
        items={historyItems}
        anchor={historyMenu.anchor}
        onClose={historyMenu.hide}
      />
      <SelectionMenu
        visible={moreMenu.open}
        title="Selection"
        items={selectionMenuItems}
        anchor={moreMenu.anchor}
        onClose={moreMenu.hide}
      />
    </SelectionBar>
  );
};

export default HarvestSelectionBar;
