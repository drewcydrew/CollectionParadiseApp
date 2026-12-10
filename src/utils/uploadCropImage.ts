import { uploadCropImageGlobal } from "../api/firebase/FirebaseService";

/**
 * Upload a crop's local image to Firebase Storage.
 *
 * This is a lightweight utility that only handles the Firebase upload step.
 * The caller is responsible for persisting the returned remoteImageUrl back to
 * SQLite and updating the crop index (e.g. via SavedCropsStorage.saveCrop +
 * upsertCropEntry) — which is already done by the bulk upload and sync flows
 * that call this helper.
 *
 * @param gardenId    The active garden ID (used as the Firebase storage prefix).
 * @param cropId      The crop ID (used as the Firebase storage path).
 * @param localImageUri  The local file URI of the image to upload.
 */
export async function uploadCropImageToCloud(
  gardenId: string,
  cropId: string,
  localImageUri: string,
): Promise<{ success: boolean; remoteImageUrl?: string }> {
  try {
    const remoteUrl = await uploadCropImageGlobal(
      gardenId,
      cropId,
      localImageUri,
    );
    return { success: true, remoteImageUrl: remoteUrl };
  } catch (error) {
    console.error("[uploadCropImageToCloud] Upload failed:", error);
    return { success: false };
  }
}
