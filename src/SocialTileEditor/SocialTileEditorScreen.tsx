import React from "react";
import { useRoute } from "@react-navigation/native";
import { Book, Crop } from "../types/types";
import { SocialTileProvider } from "../SocialTileScreen/context/SocialTileContext";
import EditorShell from "./EditorShell";

type SocialTileEditorParams = {
  crop: Crop;
  books?: Book[];
  returnTo?: string;
};

/**
 * Single-canvas social tile editor. Registered under the existing
 * "SocialTileScreen" route and takes the same params as the wizard it
 * replaces; tile state still lives in SocialTileContext, so tiles and
 * templates saved by either screen open in the other.
 */
const SocialTileEditorScreen: React.FC = () => {
  const params = useRoute().params as SocialTileEditorParams;
  return (
    <SocialTileProvider
      paramCrop={params.crop}
      paramBooks={params.books ?? params.crop?.books ?? []}
    >
      <EditorShell cropName={params.crop?.name} />
    </SocialTileProvider>
  );
};

export default SocialTileEditorScreen;
