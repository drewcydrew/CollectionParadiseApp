import React from "react";
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  StyleSheet,
  Platform,
  useWindowDimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";
import { SPACING, TYPOGRAPHY, BORDER_RADIUS, SHADOWS } from "../DesignSystem";
import Button, { IconButton } from "../../components/Button";

interface WizardChromeProps {
  screenTitle?: string;
  screenSubtitle?: string;
  currentStep: number;
  totalSteps: number;
  stepLabel: string;
  stepDescription?: string;
  onBack: () => void;
  onNext: () => void;
  onClose: () => void;
  onHelp?: () => void;
  nextDisabled?: boolean;
  nextLoading?: boolean;
  /** Label for the Next button on the last step */
  nextLabel?: string;
  /** Called when the user taps a step dot or progress segment to jump directly to that step. */
  onStepPress?: (step: number) => void;
  /** When provided (and not on the last step), shows a "Finish" shortcut button in the header. */
  onFinish?: () => void;
  /** Optional retired step shown as a de-emphasized segment between steps 2 and 3. */
  legacyStep?: { label: string; active: boolean; onPress: () => void };
  /** Replaces the "Step X of Y" header text (used for the off-sequence legacy step). */
  stepIndicatorLabel?: string;
  /** Short label for each step; shown below progress segments on wide screens or the last step. */
  stepLabels?: string[];
  children: React.ReactNode;
}

const WizardChrome: React.FC<WizardChromeProps> = ({
  screenTitle,
  screenSubtitle,
  currentStep,
  totalSteps,
  stepLabel,
  stepDescription,
  onBack,
  onNext,
  onClose,
  onHelp,
  nextDisabled = false,
  nextLoading = false,
  nextLabel,
  onStepPress,
  onFinish,
  legacyStep,
  stepIndicatorLabel,
  stepLabels,
  children,
}) => {
  const { colours } = useTheme();
  const s = styles(colours);

  const { width: screenWidth } = useWindowDimensions();
  const isWide = screenWidth >= 700;
  const isFirst = currentStep === 1;
  const isLast = currentStep === totalSteps;
  const finalNextLabel = nextLabel ?? (isLast ? "Done" : "Next");

  return (
    <SafeAreaView style={s.container} edges={["top", "left", "right"]}>
      {/* ── Header ─────────────────────────────────────────────────────── */}
      <View style={s.header}>
        {/* Back / placeholder */}
        {isFirst ? (
          <View style={s.headerSide} />
        ) : (
          <Button
            label="Back"
            icon="chevron-back"
            variant="ghost"
            size="sm"
            style={s.headerBackButton}
            onPress={onBack}
          />
        )}

        {/* Title */}
        <View style={s.headerCenter}>
          {screenTitle ? (
            <>
              <View style={s.brandRow}>
                <Image
                  source={require("../../../assets/logonew.png")}
                  style={s.headerIcon}
                  resizeMode="contain"
                />
                <View style={s.brandTextBlock}>
                  <Text style={s.headerTitle}>{screenTitle}</Text>
                  <Text style={s.headerSubtitle} numberOfLines={1}>
                    {screenSubtitle ?? "No crop loaded"}
                  </Text>
                </View>
              </View>
              <Text style={s.stepMetaText}>
                {stepIndicatorLabel ?? `Step ${currentStep} of ${totalSteps}`} •{" "}
                {stepLabel}
              </Text>
            </>
          ) : (
            <>
              <Text style={s.headerTitle}>{stepLabel}</Text>
              <Text style={s.headerSubtitle}>
                {stepIndicatorLabel ?? `Step ${currentStep} of ${totalSteps}`}
              </Text>
            </>
          )}
        </View>

        {/* Finish + Close */}
        <View style={[s.headerSide, s.headerSideRight]}>
          {onHelp && (
            <IconButton
              icon="help-circle-outline"
              accessibilityLabel="Open help"
              variant="ghost"
              size="sm"
              onPress={onHelp}
            />
          )}
          {onFinish && !isLast && (
            <Button
              label="Finish"
              icon="checkmark-done-outline"
              iconPosition="right"
              variant="secondary"
              size="sm"
              style={s.finishButton}
              onPress={onFinish}
            />
          )}
          <IconButton
            icon="close"
            accessibilityLabel="Close Social Tile"
            variant="ghost"
            size="sm"
            onPress={onClose}
          />
        </View>
      </View>

      {/* ── Progress bar ───────────────────────────────────────────────── */}
      <View style={s.progressRow}>
        {(() => {
          const legacyActive = !!legacyStep?.active;
          const segments = Array.from({ length: totalSteps }).map((_, i) => {
            const segmentStep = i + 1;
            const label = stepLabels?.[i];
            const showLabel = !!(label && (isWide || isLast));
            const inner = (
              <>
                <View
                  style={[
                    s.progressSegment,
                    i < currentStep ? s.progressActive : s.progressInactive,
                    i < totalSteps - 1 && s.progressSegmentGap,
                  ]}
                />
                {showLabel && (
                  <Text
                    style={[
                      s.progressLabel,
                      !legacyActive &&
                        segmentStep === currentStep &&
                        s.progressLabelActive,
                    ]}
                    numberOfLines={1}
                  >
                    {label}
                  </Text>
                )}
              </>
            );
            return onStepPress ? (
              <TouchableOpacity
                key={`step-${i}`}
                style={[
                  s.progressSegmentTouch,
                  showLabel && s.progressSegmentTouchLabeled,
                ]}
                onPress={() => onStepPress(segmentStep)}
                hitSlop={{ top: 8, bottom: 8 }}
                activeOpacity={0.7}
              >
                {inner}
              </TouchableOpacity>
            ) : (
              <View
                key={`step-${i}`}
                style={[
                  s.progressSegmentTouch,
                  showLabel && s.progressSegmentTouchLabeled,
                ]}
              >
                {inner}
              </View>
            );
          });

          if (legacyStep) {
            const showLabel = isWide || isLast;
            segments.splice(
              2,
              0,
              <TouchableOpacity
                key="step-legacy"
                style={[
                  s.legacySegmentTouch,
                  showLabel && s.progressSegmentTouchLabeled,
                ]}
                onPress={legacyStep.onPress}
                hitSlop={{ top: 8, bottom: 8 }}
                activeOpacity={0.7}
              >
                <View
                  style={[
                    s.progressSegment,
                    s.progressSegmentGap,
                    legacyActive ? s.legacySegmentActive : s.legacySegment,
                  ]}
                />
                {showLabel && (
                  <Text
                    style={[
                      s.progressLabel,
                      s.legacyLabel,
                      legacyActive && s.legacyLabelActive,
                    ]}
                    numberOfLines={1}
                  >
                    {legacyStep.label}
                  </Text>
                )}
              </TouchableOpacity>,
            );
          }

          return segments;
        })()}
      </View>

      {/* ── Optional step description ───────────────────────────────────── */}
      {!!stepDescription && (
        <View style={s.descriptionRow}>
          <Text style={s.descriptionText}>{stepDescription}</Text>
        </View>
      )}

      {/* ── Step content ───────────────────────────────────────────────── */}
      <View style={s.content}>{children}</View>

      {/* ── Footer navigation ──────────────────────────────────────────── */}
      <SafeAreaView edges={["bottom"]} style={s.footer}>
        <Button
          label="Back"
          icon="chevron-back"
          variant="neutral"
          size="sm"
          style={[s.footerButton, isFirst && s.hidden]}
          onPress={onBack}
          disabled={isFirst}
        />

        {/* Step dots */}
        <View style={s.stepDots}>
          {Array.from({ length: totalSteps }).map((_, i) => {
            const dotStep = i + 1;
            const isActive = !legacyStep?.active && dotStep === currentStep;
            const dotEl = (
              <View style={[s.dot, isActive ? s.dotActive : s.dotInactive]} />
            );
            const stepDot = onStepPress ? (
              <TouchableOpacity
                key={`dot-${i}`}
                onPress={() => onStepPress(dotStep)}
                hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
                activeOpacity={0.7}
                style={isActive ? s.dotTouchActive : undefined}
              >
                {dotEl}
              </TouchableOpacity>
            ) : (
              <View key={`dot-${i}`}>{dotEl}</View>
            );

            if (dotStep !== 2 || !legacyStep) return stepDot;
            return (
              <React.Fragment key={`dot-${i}-with-legacy`}>
                {stepDot}
                <TouchableOpacity
                  onPress={legacyStep.onPress}
                  hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
                  activeOpacity={0.7}
                >
                  <View
                    style={[
                      s.legacyDot,
                      legacyStep.active
                        ? s.legacyDotActive
                        : s.legacyDotInactive,
                    ]}
                  />
                </TouchableOpacity>
              </React.Fragment>
            );
          })}
        </View>

        <Button
          label={finalNextLabel}
          icon={nextLoading ? undefined : isLast ? "checkmark" : "chevron-forward"}
          iconPosition="right"
          variant="primary"
          size="sm"
          style={s.footerButton}
          onPress={onNext}
          disabled={nextDisabled || nextLoading}
          loading={nextLoading}
        />
      </SafeAreaView>
    </SafeAreaView>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colours.background,
    },
    // ── Header
    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: SPACING.lg,
      paddingVertical: SPACING.sm,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
      backgroundColor: colours.panelBackground,
    },
    headerSide: {
      flexDirection: "row",
      alignItems: "center",
      minWidth: 64,
    },
    headerSideRight: {
      justifyContent: "flex-end",
    },
    headerBackButton: {
      minWidth: 64,
      justifyContent: "flex-start",
      paddingHorizontal: 0,
    },
    headerCenter: {
      flex: 1,
      alignItems: "flex-start",
      paddingHorizontal: SPACING.sm,
    },
    brandRow: {
      flexDirection: "row",
      alignItems: "center",
      minWidth: 0,
    },
    headerIcon: {
      width: 28,
      height: 28,
      marginRight: 8,
    },
    brandTextBlock: {
      alignItems: "flex-start",
      minWidth: 0,
      flexShrink: 1,
    },
    headerTitle: {
      fontSize: TYPOGRAPHY.sectionTitle.fontSize,
      fontWeight: TYPOGRAPHY.sectionTitle.fontWeight,
      color: colours.text,
    },
    headerSubtitle: {
      fontSize: TYPOGRAPHY.caption.fontSize,
      color: colours.idleText ?? colours.text,
      marginTop: 1,
    },
    stepMetaText: {
      marginTop: 2,
      fontSize: 10,
      color: colours.idleText ?? colours.text,
    },
    // ── Progress bar
    progressRow: {
      flexDirection: "row",
      paddingHorizontal: SPACING.sm,
      paddingVertical: SPACING.xs,
      backgroundColor: colours.panelBackground,
    },
    progressSegment: {
      flex: 1,
      height: 4,
      borderRadius: 2,
    },
    progressSegmentTouch: {
      flex: 1,
    },
    progressSegmentTouchLabeled: {
      alignItems: "center" as const,
      paddingBottom: SPACING.xs,
    },
    progressLabel: {
      fontSize: 10,
      color: colours.idleText ?? colours.text,
      marginTop: 3,
      textAlign: "center" as const,
    },
    progressLabelActive: {
      color: colours.primary,
      fontWeight: "600" as const,
    },
    progressSegmentGap: {
      marginRight: 3,
    },
    progressActive: {
      backgroundColor: colours.primary,
    },
    progressInactive: {
      backgroundColor: colours.border,
    },
    // ── Description
    descriptionRow: {
      paddingHorizontal: SPACING.lg,
      paddingTop: SPACING.sm,
      paddingBottom: SPACING.xs,
      backgroundColor: colours.panelBackground,
      borderBottomWidth: 1,
      borderBottomColor: colours.border,
    },
    descriptionText: {
      fontSize: TYPOGRAPHY.bodySmall.fontSize,
      color: colours.idleText ?? colours.text,
      textAlign: "center",
    },
    legacySegmentTouch: {
      flex: 0.6,
      opacity: 0.65,
    },
    legacySegment: {
      backgroundColor: colours.border,
    },
    legacySegmentActive: {
      backgroundColor: colours.warning,
    },
    legacyLabel: {
      fontSize: 9,
      fontStyle: "italic" as const,
    },
    legacyLabelActive: {
      color: colours.warning,
      fontWeight: "600" as const,
    },
    // ── Content
    content: {
      flex: 1,
    },
    // ── Footer
    footer: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: SPACING.lg,
      paddingVertical: SPACING.sm,
      borderTopWidth: 1,
      borderTopColor: colours.border,
      backgroundColor: colours.panelBackground,
    },
    footerButton: {
      minWidth: 90,
      paddingHorizontal: SPACING.lg,
    },
    // ── Step dots
    stepDots: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
    },
    dot: {
      width: 7,
      height: 7,
      borderRadius: 4,
    },
    dotActive: {
      backgroundColor: colours.primary,
    },
    dotInactive: {
      backgroundColor: colours.border,
    },
    dotTouchActive: {
      // Slightly larger hit area indicator for the active dot
      transform: [{ scale: 1.2 }],
    },
    legacyDot: {
      width: 5,
      height: 5,
      borderRadius: 3,
      opacity: 0.7,
    },
    legacyDotActive: {
      backgroundColor: colours.warning,
    },
    legacyDotInactive: {
      backgroundColor: colours.border,
    },
    finishButton: {
      marginRight: SPACING.sm,
    },
    hidden: {
      opacity: 0,
      pointerEvents: "none" as any,
    },
  });

export default WizardChrome;
