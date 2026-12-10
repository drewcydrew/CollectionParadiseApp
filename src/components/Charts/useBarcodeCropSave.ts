import { useRef, useState } from "react";
import { useNavigation } from "@react-navigation/native";
import type { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import type { Crop, TabParamList } from "../../types/types";
import { useSettings } from "../../context/EndpointSettings";
import { useCrop } from "../../context/crop/CropContext";
import { useGarden } from "../../context/garden/GardenContext";
import { useSaveCropPreferences } from "../../context/SaveCropPreferencesContext";
import { fetchResultsByBarcodes, MAX_RESULTS_BY_BARCODES } from "../../api/results";
import { prepareBooksForCropSave } from "../../api/cropSavePreprocessing";
import { DEFAULT_CROP_TYPE } from "../../utils/cropType";
import { createBarcodeCrop } from "./barcodeCrop";

export type BarcodeCropPhase = "fetching" | "saving" | null;

type CreateBarcodeCropRequest = {
  barcodes: string[];
  name: string;
  openInHarvest: boolean;
};

export const useBarcodeCropSave = () => {
  const { serverlessUrl } = useSettings();
  const { activeGardenId } = useGarden();
  const { createAndLoadCrop } = useCrop();
  const { openAfterSaving } = useSaveCropPreferences();
  const navigation = useNavigation<BottomTabNavigationProp<TabParamList, "Analysis">>();
  const [phase, setPhase] = useState<BarcodeCropPhase>(null);
  const savingRef = useRef(false);
  const contextRef = useRef({ serverlessUrl, activeGardenId });
  contextRef.current = { serverlessUrl, activeGardenId };

  const createCrop = async ({ barcodes, name, openInHarvest }: CreateBarcodeCropRequest) => {
    if (savingRef.current) throw new Error("A crop is already being created.");
    if (!name.trim()) throw new Error("Please enter a crop name.");
    if (!serverlessUrl) throw new Error("No server is configured. Select a server and try again.");
    const gardenId = activeGardenId ?? "Demo";
    savingRef.current = true;
    setPhase("fetching");
    try {
      const { crop, missingCount } = await createBarcodeCrop<Crop>(barcodes, MAX_RESULTS_BY_BARCODES, {
        hydrate: (requested) => fetchResultsByBarcodes(serverlessUrl, requested, true),
        prepare: (books) => prepareBooksForCropSave(serverlessUrl, books, {
          includeCheckoutHistory: true,
        }),
        checkContext: () => {
          if (contextRef.current.serverlessUrl !== serverlessUrl ||
              (contextRef.current.activeGardenId ?? "Demo") !== gardenId) {
            throw new Error("The server or garden changed while fetching items. Please try again.");
          }
        },
        onSaving: () => setPhase("saving"),
        create: (books) => createAndLoadCrop(gardenId, name.trim(), undefined, DEFAULT_CROP_TYPE, books),
      });
      if (openInHarvest) {
        navigation.navigate("Harvest", { cropId: crop.id, clearFilters: true });
      }
      return { missingCount };
    } finally {
      savingRef.current = false;
      setPhase(null);
    }
  };

  return { createCrop, phase, openAfterSaving };
};
