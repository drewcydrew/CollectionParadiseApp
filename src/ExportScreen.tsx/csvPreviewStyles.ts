import { StyleSheet } from "react-native";
import { lightColours } from "../styles/colours";

export const csvPreviewStyles = (colours: typeof lightColours) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colours.background,
    },
    emptyContainer: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      padding: 20,
    },
    emptyText: {
      fontSize: 16,
      color: colours.idleText,
    },
    contentArea: {
      flex: 1,
      flexDirection: "row",
    },
    configPanel: {
      width: 380,
      maxWidth: "60%",
      backgroundColor: colours.panelBackground,
      borderRightWidth: 1,
      borderRightColor: colours.border,
    },
    configHeader: {
      paddingHorizontal: 12,
      paddingTop: 12,
      paddingBottom: 8,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
    },
    configHeaderRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },
    configSectionTitle: {
      fontSize: 14,
      fontWeight: "600",
      color: colours.text,
    },
    configCount: {
      flex: 1,
      fontSize: 12,
      color: colours.idleText,
    },
    configHint: {
      fontSize: 11,
      color: colours.idleText,
      marginTop: 4,
    },
    configScrollView: {
      flex: 1,
    },
    configList: {
      paddingHorizontal: 12,
      paddingVertical: 4,
    },
    configFooter: {
      paddingHorizontal: 12,
      paddingVertical: 4,
      borderTopWidth: 1,
      borderTopColor: colours.border,
    },
    textAction: {
      paddingVertical: 4,
      paddingHorizontal: 6,
      borderRadius: 4,
    },
    textActionLabel: {
      fontSize: 12,
      color: colours.primary,
      fontWeight: "500",
    },
    configToggle: {
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: 6,
    },
    columnOrderRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      minHeight: 34,
      borderBottomWidth: 1,
      borderBottomColor: colours.border + "40",
    },
    columnOrderToggle: {
      flex: 1,
      minWidth: 0,
    },
    moveButton: {
      paddingVertical: 6,
      paddingHorizontal: 3,
    },
    checkbox: {
      width: 18,
      height: 18,
      borderRadius: 4,
      borderWidth: 2,
      borderColor: colours.border,
      backgroundColor: colours.background,
      justifyContent: "center",
      alignItems: "center",
      marginRight: 8,
    },
    checkboxChecked: {
      backgroundColor: colours.primary,
      borderColor: colours.primary,
    },
    configToggleText: {
      fontSize: 13,
      color: colours.text,
      flex: 1,
    },
    configToggleTextOff: {
      color: colours.idleText,
    },
    previewContainer: {
      flex: 1,
      minWidth: 0,
      backgroundColor: colours.background,
    },
    toolbar: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      paddingHorizontal: 16,
      paddingVertical: 10,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
      backgroundColor: colours.panelBackground,
    },
    toolbarTitleContainer: {
      flex: 1,
      minWidth: 0,
    },
    toolbarTitle: {
      fontSize: 16,
      fontWeight: "600",
      color: colours.text,
    },
    toolbarSubtitle: {
      fontSize: 12,
      color: colours.idleText,
      marginTop: 2,
    },
    csvPreviewWrapper: {
      flex: 1,
      margin: 12,
    },
    csvPreview: {
      flex: 1,
      backgroundColor: colours.background,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colours.border,
    },
    csvPreviewContent: {
      flexGrow: 1,
    },
    csvTable: {
      flexGrow: 1,
      flexShrink: 0,
    },
    csvBody: {
      flex: 1,
    },
    csvHeader: {
      flexDirection: "row",
      backgroundColor: colours.panelBackground,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
    },
    csvHeaderCell: {
      width: 160,
      flexDirection: "row",
      alignItems: "stretch",
      borderRightWidth: 1,
      borderRightColor: colours.border + "40",
    },
    csvHeaderSort: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      paddingLeft: 10,
      paddingRight: 4,
      paddingVertical: 8,
    },
    csvHeaderCopy: {
      justifyContent: "center",
      alignItems: "center",
      paddingHorizontal: 8,
    },
    csvHeaderLabel: {
      flex: 1,
      fontSize: 12,
      fontWeight: "600",
      color: colours.text,
    },
    csvRow: {
      flexDirection: "row",
      borderBottomWidth: 1,
      borderBottomColor: colours.border + "30",
    },
    csvRowAlternate: {
      backgroundColor: colours.panelBackground + "50",
    },
    csvCell: {
      width: 160,
      paddingHorizontal: 10,
      paddingVertical: 7,
      borderRightWidth: 1,
      borderRightColor: colours.border + "20",
      justifyContent: "center",
    },
    csvCellText: {
      fontSize: 11,
      color: colours.text,
    },
    csvMoreIndicator: {
      padding: 12,
      backgroundColor: colours.panelBackground + "50",
    },
    csvMoreText: {
      fontSize: 12,
      color: colours.idleText,
      fontStyle: "italic",
      textAlign: "center",
    },
  });
