import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Panel from "./Panel";
import { useTheme } from "../context/ThemeContext";
import { lightColours } from "../styles/colours";
import { fetchItemsCount } from "../api/libraryCollectionStats";
import { getCollectionsInGroup } from "../utils/collectionGroupings";
import { useSettings } from "../context/EndpointSettings";
import Button, { IconButton } from "./Button";

// Add interface for the count structure
interface ItemsCount {
  total: number;
  onLoan: number;
  available: number;
}

interface AuthorTitleSelectorProps {
  author: string;
  title: string;
  subject?: string; // Add subject prop
  updateParameters: (author: string, title: string, subject: string) => void; // Add subject to callback
  // Add props to receive library and collection selection for count display
  libraryCode?: string;
  collectionCode?: string;
  expanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
  // NEW: Add bypass-specific callback
  onBypassChange?: (
    isBypassed: boolean,
    author: string,
    title: string,
    subject: string,
  ) => void; // Add subject to bypass callback
}

const AuthorTitleSelector: React.FC<AuthorTitleSelectorProps> = ({
  author,
  title,
  subject = "", // Add subject with default value
  updateParameters,
  libraryCode = "",
  collectionCode = "ALL",
  expanded: externalExpanded,
  onExpandedChange,
  onBypassChange,
}) => {
  const [internalIsExpanded, setInternalIsExpanded] = useState(false);
  const isExpanded = externalExpanded ?? internalIsExpanded;

  const handleExpandedChange = (expanded: boolean) => {
    onExpandedChange?.(expanded);
    if (externalExpanded === undefined) {
      setInternalIsExpanded(expanded);
    }
  };

  // Local editing state for form inputs
  const [editingAuthor, setEditingAuthor] = useState(author);
  const [editingTitle, setEditingTitle] = useState(title);
  const [editingSubject, setEditingSubject] = useState(subject); // Add subject editing state

  // Add state for item counts
  const [itemCount, setItemCount] = useState<ItemsCount | null>(null);
  const [countLoading, setCountLoading] = useState(false);

  // Add bypass state
  const [isBypassed, setIsBypassed] = useState(false);

  // Get settings context for serverless URL
  const { serverlessUrl } = useSettings();

  // Use theme context instead of useColorScheme
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  // Sync editing state when props change
  useEffect(() => {
    setEditingAuthor(author);
    setEditingTitle(title);
    setEditingSubject(subject); // Sync subject
  }, [author, title, subject]);

  // Check if editing state differs from props
  const hasUnsavedChanges =
    editingAuthor.trim() !== author.trim() ||
    editingTitle.trim() !== title.trim() ||
    editingSubject.trim() !== subject.trim(); // Include subject in unsaved changes check

  // Apply changes function
  const applyChanges = () => {
    updateParameters(
      editingAuthor.trim(),
      editingTitle.trim(),
      editingSubject.trim(),
    ); // Include subject
  };

  // Clear function - updated to immediately update parameters
  const handleClear = () => {
    setEditingAuthor("");
    setEditingTitle("");
    setEditingSubject(""); // Clear subject
    setIsBypassed(false); // Reset bypass when clearing
    // Immediately call updateParameters to trigger chart update in AnalyzeScreen
    updateParameters("", "", ""); // Include empty subject
  };

  // NEW: Bypass function - temporarily ignore filters without clearing form
  const handleBypass = () => {
    if (isBypassed) {
      // Un-bypass: restore the current form values
      setIsBypassed(false);
      if (onBypassChange) {
        onBypassChange(
          false,
          editingAuthor.trim(),
          editingTitle.trim(),
          editingSubject.trim(),
        ); // Include subject
      } else {
        updateParameters(
          editingAuthor.trim(),
          editingTitle.trim(),
          editingSubject.trim(),
        ); // Include subject
      }
    } else {
      // Bypass: apply empty filters but keep form values
      setIsBypassed(true);
      if (onBypassChange) {
        // When bypassing, pass empty strings to remove author/title/subject from query
        onBypassChange(true, "", "", ""); // Include empty subject
      } else {
        updateParameters("", "", ""); // Include empty subject
      }
    }
  };

  // Fetch item counts for current committed values OR bypassed state
  useEffect(() => {
    if (!libraryCode || !serverlessUrl) {
      setItemCount(null);
      return;
    }

    // Use empty strings if bypassed, otherwise use committed values
    const authorForCount = isBypassed ? "" : author.trim();
    const titleForCount = isBypassed ? "" : title.trim();
    const subjectForCount = isBypassed ? "" : subject.trim(); // NEW: Add subject for count

    // If not bypassed and no author/title/subject, don't fetch count
    if (!isBypassed && !authorForCount && !titleForCount && !subjectForCount) {
      setItemCount(null);
      return;
    }

    const fetchCount = async () => {
      try {
        setCountLoading(true);

        // Build parameters similar to other count requests
        const params: any = {};

        // Add libraryCode if not "ALL_LIBRARIES"
        if (libraryCode !== "ALL_LIBRARIES") {
          params.libraryCode = libraryCode;
        }

        // Handle collection groups vs individual collections
        if (collectionCode && collectionCode.startsWith("GROUP_")) {
          const groupName = collectionCode
            .replace("GROUP_", "")
            .replace(/_/g, " ");
          const collectionsInGroup = getCollectionsInGroup(groupName);
          if (collectionsInGroup.length > 0) {
            params.collectionCodes = collectionsInGroup;
          }
        } else if (collectionCode && collectionCode !== "ALL") {
          params.collectionCode = collectionCode;
        }

        // Add author, title, and subject parameters only if not bypassed and they have values
        if (!isBypassed) {
          if (authorForCount) {
            params.author = authorForCount;
          }
          if (titleForCount) {
            params.title = titleForCount;
          }
          if (subjectForCount) {
            // NEW: Add subject parameter
            params.subject = subjectForCount;
          }
        }
        // When bypassed, we don't add author/title/subject params (effectively empty)

        // NOW USES serverlessUrl from context
        const countResponse = await fetchItemsCount(serverlessUrl, params);
        setItemCount(countResponse);
      } catch (error) {
        console.error("Error fetching search count:", error);
        setItemCount(null);
      } finally {
        setCountLoading(false);
      }
    };

    fetchCount();
  }, [
    author,
    title,
    subject,
    libraryCode,
    collectionCode,
    isBypassed,
    serverlessUrl,
  ]); // NEW: Add subject to dependencies

  // Helper function to get count display text
  const getCountDisplayText = () => {
    if (countLoading) return "Counting...";
    if (itemCount === null) return "";
    if (itemCount.total === 0) return "No matches";
    return `${itemCount.total.toLocaleString()} matches`;
  };

  // Helper function to get count color
  const getCountColor = () => {
    if (countLoading) return colours.text;
    if (itemCount === null || itemCount.total === 0) return colours.text;
    return colours.secondary; // Saffron Gold — positive match count
  };

  // Check if we should show count in header
  const shouldShowHeaderCount = () => {
    return (
      !isExpanded &&
      (author.trim() || title.trim() || subject.trim() || isBypassed)
    );
  };

  // NEW: Helper function to get filter summary
  const getFilterSummary = () => {
    const filters = [];

    if (author && author.trim()) {
      filters.push(`Author: ${author}`);
    }
    if (title && title.trim()) {
      filters.push(`Title: ${title}`);
    }
    if (subject && subject.trim()) {
      filters.push(`Subject: ${subject}`);
    }

    return filters.length > 0 ? filters.join(", ") : "";
  };

  const getCollapsedSummary = (): string => {
    if (isExpanded || !libraryCode) return "";
    if (isBypassed) return "Bypassed";

    const filterSummary = getFilterSummary();
    const countText =
      itemCount !== null ? itemCount.total.toLocaleString() : "";

    if (filterSummary && countText) return `${filterSummary}, ${countText}`;
    if (filterSummary) return filterSummary;
    if (countText) return countText;
    return "";
  };

  const titleAdornment = (
    <>
      {hasUnsavedChanges && (
        <View style={themedStyles.unsavedIndicator}>
          <Ionicons name="ellipse" size={8} color={colours.icon} />
        </View>
      )}
      {isBypassed && (
        <View style={themedStyles.bypassIndicator}>
          <Ionicons name="eye-off" size={12} color={colours.warning} />
        </View>
      )}
    </>
  );

  return (
    <Panel
      title="Author, Title & Subject"
      summary={getCollapsedSummary()}
      collapsible
      expanded={isExpanded}
      onExpandedChange={handleExpandedChange}
      collapseAccessibilityLabel={
        isExpanded ? "Collapse search section" : "Expand search section"
      }
      headerAdornment={titleAdornment}
      headerActions={
        <View style={themedStyles.headerButtons}>
          <IconButton
            icon={isBypassed ? "eye-off" : "eye"}
            accessibilityLabel={isBypassed ? "Restore filters" : "Bypass filters"}
            size="sm"
            variant={isBypassed ? "primary" : "ghost"}
            onPress={handleBypass}
            disabled={
              !editingAuthor.trim() &&
              !editingTitle.trim() &&
              !editingSubject.trim() &&
              !isBypassed
            }
          />

          <IconButton
            icon="close"
            accessibilityLabel="Clear author, title, and subject"
            size="sm"
            variant="ghost"
            onPress={handleClear}
            disabled={!author.trim() && !title.trim() && !subject.trim()}
          />
        </View>
      }
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        nestedScrollEnabled={true}
      >
        {isBypassed && (
          <View style={themedStyles.bypassNotice}>
            <Ionicons name="eye-off" size={16} color={colours.warning} />
            <Text style={themedStyles.bypassNoticeText}>
              Filters bypassed - showing all items
            </Text>
          </View>
        )}

        <View style={themedStyles.inputGroup}>
          <Text style={themedStyles.inputLabel}>Author</Text>
          <View style={themedStyles.inputContainer}>
            <TextInput
              style={[
                themedStyles.input,
                isBypassed && themedStyles.inputBypassed,
              ]}
              value={editingAuthor}
              onChangeText={setEditingAuthor}
              placeholder={isBypassed ? "Bypassed" : "Enter author name"}
              placeholderTextColor={isBypassed ? colours.warning : colours.text}
              returnKeyType="search"
              onSubmitEditing={applyChanges}
              accessibilityLabel="Author"
              editable={!isBypassed}
            />
            {isBypassed && editingAuthor.trim() && (
              <View style={themedStyles.bypassOverlay}>
                <Ionicons name="eye-off" size={16} color={colours.warning} />
                <Text style={themedStyles.bypassOverlayText}>Bypassed</Text>
              </View>
            )}
          </View>
        </View>

        <View style={themedStyles.inputGroup}>
          <Text style={themedStyles.inputLabel}>Title</Text>
          <View style={themedStyles.inputContainer}>
            <TextInput
              style={[
                themedStyles.input,
                isBypassed && themedStyles.inputBypassed,
              ]}
              value={editingTitle}
              onChangeText={setEditingTitle}
              placeholder={isBypassed ? "Bypassed" : "Enter book title"}
              placeholderTextColor={isBypassed ? colours.warning : colours.text}
              returnKeyType="search"
              onSubmitEditing={applyChanges}
              accessibilityLabel="Title"
              editable={!isBypassed}
            />
            {isBypassed && editingTitle.trim() && (
              <View style={themedStyles.bypassOverlay}>
                <Ionicons name="eye-off" size={16} color={colours.warning} />
                <Text style={themedStyles.bypassOverlayText}>Bypassed</Text>
              </View>
            )}
          </View>
        </View>

        <View style={themedStyles.inputGroup}>
          <Text style={themedStyles.inputLabel}>Subject</Text>
          <View style={themedStyles.inputContainer}>
            <TextInput
              style={[
                themedStyles.input,
                isBypassed && themedStyles.inputBypassed,
              ]}
              value={editingSubject}
              onChangeText={setEditingSubject}
              placeholder={isBypassed ? "Bypassed" : "Enter subject"}
              placeholderTextColor={isBypassed ? colours.warning : colours.text}
              returnKeyType="search"
              onSubmitEditing={applyChanges}
              accessibilityLabel="Subject"
              editable={!isBypassed}
            />
            {isBypassed && editingSubject.trim() && (
              <View style={themedStyles.bypassOverlay}>
                <Ionicons name="eye-off" size={16} color={colours.warning} />
                <Text style={themedStyles.bypassOverlayText}>Bypassed</Text>
              </View>
            )}
          </View>
        </View>

        <View style={themedStyles.actionSection}>
          <View style={themedStyles.actionButtons}>
            <Button
              label="Apply"
              icon="checkmark"
              variant="primary"
              size="sm"
              onPress={applyChanges}
              disabled={!hasUnsavedChanges || isBypassed}
              accessibilityLabel="Apply author, title, and subject filters"
            />
          </View>

          {isBypassed ? (
            <Text style={themedStyles.bypassStatus}>
              Filters are bypassed - click eye icon to restore
            </Text>
          ) : hasUnsavedChanges ? (
            <Text style={themedStyles.changesStatus}>
              Press Enter or click Apply to update filters
            </Text>
          ) : (
            <Text style={themedStyles.upToDateStatus}>
              Filters are up to date
            </Text>
          )}
        </View>

        {(author.trim() || title.trim() || subject.trim()) && !isBypassed && (
          <View style={themedStyles.currentSearchSection}>
            <Text style={themedStyles.currentSearchTitle}>Current Filter:</Text>
            <Text style={themedStyles.currentSearchText}>
              {[author, title, subject].filter(Boolean).join(" • ")}
            </Text>
            {itemCount !== null && (
              <Text style={themedStyles.currentSearchCount}>
                {itemCount.total.toLocaleString()} matching items
                {itemCount.onLoan > 0 && (
                  <Text style={themedStyles.onLoanCount}>
                    {" "}
                    ({itemCount.onLoan.toLocaleString()} on loan)
                  </Text>
                )}
              </Text>
            )}
          </View>
        )}
      </ScrollView>
    </Panel>
  );
};

const isWeb = Platform.OS === "web";
const webTextSize = (baseSize: number) => {
  if (!isWeb) return baseSize;
  if (baseSize >= 16) return baseSize + 3;
  if (baseSize >= 13) return baseSize + 2;
  return baseSize + 1.5;
};

// Update styles to accept colours as a parameter
const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    unsavedIndicator: {
      marginLeft: 8,
      alignItems: "center",
      justifyContent: "center",
    },
    headerButtons: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      flexShrink: 0,
    },
    headerButton: {
      padding: 6,
      borderRadius: 4,
      alignItems: "center",
      justifyContent: "center",
      minWidth: 28,
      minHeight: 28,
    },
    clearButton: {
      backgroundColor: colours.background,
      borderWidth: 1,
      borderColor: colours.border,
    },
    disabledButton: {
      opacity: 0.5,
    },
    countDisplay: {
      fontSize: webTextSize(12),
      fontWeight: "600",
      marginLeft: 8,
    },
    inputGroup: {
      marginBottom: 16,
    },
    inputContainer: {
      position: "relative",
    },
    inputLabel: {
      fontSize: webTextSize(14),
      marginBottom: 8,
      color: colours.text,
      fontWeight: "500",
    },
    input: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: isWeb ? 8 : 6,
      padding: 12,
      paddingHorizontal: isWeb ? 14 : 12,
      minHeight: isWeb ? 48 : undefined,
      fontSize: webTextSize(16),
      color: colours.text,
      backgroundColor: colours.background,
    },
    inputBypassed: {
      backgroundColor: colours.background,
      borderColor: colours.warning,
      color: colours.text,
      opacity: 1, // Keep opacity at 1 so text is visible
    },
    bypassOverlay: {
      position: "absolute",
      top: 0,
      right: 0,
      bottom: 0,
      justifyContent: "center",
      alignItems: "center",
      paddingHorizontal: 12,
      backgroundColor: colours.warningBackground,
      borderTopRightRadius: 6,
      borderBottomRightRadius: 6,
      borderLeftWidth: 1,
      borderLeftColor: colours.warning,
      flexDirection: "row",
      gap: 4,
    },
    bypassOverlayText: {
      fontSize: webTextSize(10),
      color: colours.warning,
      fontWeight: "600",
    },
    actionSection: {
      marginTop: 16,
      alignItems: "center",
    },
    actionButtons: {
      flexDirection: "row",
      gap: 12,
      justifyContent: "center",
    },
    actionButton: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 16,
      paddingVertical: 8,
      borderRadius: isWeb ? 8 : 6,
      minHeight: isWeb ? 42 : undefined,
      minWidth: 80,
      justifyContent: "center",
    },
    applyButton: {
      backgroundColor: colours.primary, // Persian Teal — primary CTA
    },
    applyButtonText: {
      color: colours.background,
      fontSize: webTextSize(14),
      fontWeight: "500",
      marginLeft: 4,
    },
    changesStatus: {
      fontSize: webTextSize(12),
      color: colours.text,
      marginTop: 8,
      fontStyle: "italic",
    },
    upToDateStatus: {
      fontSize: webTextSize(12),
      color: colours.text,
      marginTop: 8,
      fontStyle: "italic",
    },
    currentSearchSection: {
      marginTop: 16,
      padding: 12,
      backgroundColor: colours.background,
      borderRadius: 6,
      borderWidth: 1,
      borderColor: colours.border,
    },
    currentSearchTitle: {
      fontSize: webTextSize(12),
      fontWeight: "600",
      color: colours.text,
      marginBottom: 4,
    },
    currentSearchText: {
      fontSize: webTextSize(14),
      color: colours.text,
      marginBottom: 4,
    },
    currentSearchCount: {
      fontSize: webTextSize(12),
      color: colours.text,
      fontStyle: "italic",
    },
    onLoanCount: {
      color: colours.text,
    },
    collapsedSummary: {
      color: colours.text,
      fontSize: webTextSize(13),
      marginTop: 8,
      fontStyle: "italic",
    },
    changesIndicator: {
      color: colours.text,
      fontStyle: "italic",
    },
    noFilterText: {
      color: colours.text,
      fontStyle: "italic",
    },
    bypassIndicator: {
      marginLeft: 4,
      alignItems: "center",
      justifyContent: "center",
    },
    bypassButton: {
      backgroundColor: colours.background,
      borderWidth: 1,
      borderColor: colours.border,
    },
    bypassButtonActive: {
      backgroundColor: colours.warning,
      borderColor: colours.warning,
    },
    bypassNotice: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colours.warningBackground,
      borderColor: colours.warning,
      borderWidth: 1,
      borderRadius: 6,
      padding: 8,
      marginBottom: 16,
    },
    bypassNoticeText: {
      marginLeft: 8,
      fontSize: webTextSize(12),
      color: colours.warning,
      fontWeight: "500",
    },
    bypassStatus: {
      fontSize: webTextSize(12),
      color: colours.warning,
      marginTop: 8,
      fontStyle: "italic",
    },
    bypassedText: {
      color: colours.warning,
      fontStyle: "italic",
    },
  });

export default AuthorTitleSelector;
