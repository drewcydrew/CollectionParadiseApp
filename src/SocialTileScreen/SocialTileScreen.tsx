import React, { useCallback, useRef, useState } from "react";
import { useNavigation, useRoute } from "@react-navigation/native";
import { StackNavigationProp } from "@react-navigation/stack";
import { Platform, Linking } from "react-native";
import { Book, Crop } from "../types/types";
import { SocialTileProvider, useSocialTile } from "./context/SocialTileContext";
import WizardChrome from "./components/WizardChrome";
import Step1Setup from "./steps/Step1Setup";
import Step3Covers from "./steps/Step2Covers";
import Step5Text from "./steps/Step3Text";
import Step7Preview from "./steps/Step5Preview";
import Step6FreeDraw from "./steps/Step4FreeDraw";
import { guideDocUrl } from "../config/links";

// ─── Route params type ────────────────────────────────────────────────────────

type SocialTileScreenParams = {
  crop: Crop;
  books?: Book[];
  returnTo?: string;
};

// ─── Step metadata ────────────────────────────────────────────────────────────

const STEP_META: Array<{
  label: string;
  description: string;
}> = [
  {
    label: "Format & Background",
    description:
      "Choose the aspect ratio, background colour or image for your tile.",
  },
  {
    label: "Covers",
    description:
      "Select which book covers to include and how they are arranged.",
  },
  {
    label: "Draw",
    description: "Add and arrange drawings, shapes, stickers, and images.",
  },
  {
    label: "Preview",
    description: "Review your tile and save it to the crop.",
  },
];

const LEGACY_TEXT_META = {
  label: "Text",
  description:
    "Legacy option kept for backwards compatibility with older tiles and templates.",
};

// ─── Outer wrapper — provides context ────────────────────────────────────────

const SocialTileScreen: React.FC = () => {
  const route = useRoute();
  const params = route.params as SocialTileScreenParams;

  return (
    <SocialTileProvider
      paramCrop={params.crop}
      paramBooks={params.books ?? params.crop?.books ?? []}
    >
      <SocialTileScreenContent cropName={params.crop?.name} />
    </SocialTileProvider>
  );
};

// ─── Inner content — consumes context ────────────────────────────────────────

const SocialTileScreenContent: React.FC<{ cropName?: string }> = ({
  cropName,
}) => {
  const navigation = useNavigation<StackNavigationProp<any>>();
  const [step7Saving, setStep7Saving] = useState(false);
  const {
    currentStep,
    totalSteps,
    nextStep,
    prevStep,
    goToStep,
    selectedCovers,
  } = useSocialTile();

  const [legacyTextVisible, setLegacyTextVisible] = useState(false);

  const effectiveCurrentStep = legacyTextVisible ? 2 : currentStep;
  const meta = legacyTextVisible
    ? LEGACY_TEXT_META
    : (STEP_META[currentStep - 1] ?? STEP_META[0]);

  // On Covers step, require at least one cover selected.
  const nextDisabled = currentStep === 2 && selectedCovers.length === 0;

  // On the final standard step the footer button triggers Save instead of navigation.
  const step7SaveRef = useRef<(() => void) | null>(null);
  const effectiveOnNext = useCallback(() => {
    if (legacyTextVisible) {
      setLegacyTextVisible(false);
      goToStep(3);
      return;
    }

    if (currentStep === totalSteps) {
      step7SaveRef.current?.();
      return;
    }

    if (currentStep === 2) {
      goToStep(3);
      return;
    }

    nextStep();
  }, [currentStep, goToStep, legacyTextVisible, nextStep, totalSteps]);

  const effectiveOnBack = useCallback(() => {
    if (legacyTextVisible) {
      setLegacyTextVisible(false);
      goToStep(2);
      return;
    }

    prevStep();
  }, [goToStep, legacyTextVisible, prevStep]);

  const handleStepPress = useCallback(
    (step: number) => {
      setLegacyTextVisible(false);
      goToStep(step);
    },
    [goToStep],
  );

  const handleClose = useCallback(() => {
    navigation.goBack();
  }, [navigation]);

  const handleOpenSocialTileHelp = useCallback(() => {
    const url =
      guideDocUrl("harvesting/social-tiles");

    if (Platform.OS === "web") {
      window.open(url, "_blank", "noopener,noreferrer");
      return;
    }

    void Linking.openURL(url).catch((error) => {
      console.warn(
        "[SocialTileScreen] Failed to open Social Tile help:",
        error,
      );
    });
  }, []);

  const renderStep = () => {
    if (legacyTextVisible) {
      return <Step5Text />;
    }

    switch (currentStep) {
      case 1:
        return <Step1Setup />;
      case 2:
        return <Step3Covers />;
      case 3:
        return <Step6FreeDraw />;
      case 4:
        return (
          <Step7Preview
            saveFnRef={step7SaveRef}
            onSavingChange={setStep7Saving}
          />
        );
      default:
        return <Step1Setup />;
    }
  };

  return (
    <WizardChrome
      screenTitle="Social Tile"
      screenSubtitle={cropName ?? "No crop loaded"}
      currentStep={effectiveCurrentStep}
      totalSteps={totalSteps}
      stepLabel={meta.label}
      stepDescription={meta.description}
      onBack={effectiveOnBack}
      onNext={effectiveOnNext}
      onClose={handleClose}
      onHelp={handleOpenSocialTileHelp}
      onStepPress={handleStepPress}
      nextDisabled={nextDisabled}
      nextLoading={currentStep === totalSteps && step7Saving}
      nextLabel={
        currentStep === totalSteps - 1
          ? "Preview"
          : currentStep === totalSteps
            ? step7Saving
              ? "Saving..."
              : "Save"
            : undefined
      }
      onFinish={
        currentStep !== totalSteps ? () => goToStep(totalSteps) : undefined
      }
      stepLabels={STEP_META.map((m) => m.label)}
      legacyStep={{
        label: "2B Legacy",
        active: legacyTextVisible,
        onPress: () => setLegacyTextVisible(true),
      }}
      stepIndicatorLabel={legacyTextVisible ? "Step 2B · Legacy" : undefined}
    >
      {renderStep()}
    </WizardChrome>
  );
};

export default SocialTileScreen;
