import {
  collection,
  getDocs,
  setDoc,
  doc,
  deleteDoc,
  getDoc,
  writeBatch,
  updateDoc,
  serverTimestamp,
  query,
  limit,
} from "@firebase/firestore";
import { initializeFirebaseWithConfig } from "./firebaseConfig";
import { Book } from "../../types/types";
import {
  getStorage,
  ref,
  uploadBytes,
  getDownloadURL,
  deleteObject,
} from "firebase/storage";
import { Crop } from "../../types/types";
import { actions } from "../../context/SavedCropsReducer";
import { Garden } from "../../types/types";
import { Platform } from "react-native";
import {
  AUTH_FIREBASE_CONFIG,
  type FirebaseConfig,
} from "../../config/authConfig";

// Index for crop-set collections
const CROP_SETS_INDEX = "cropSets";

// Cross-platform limits for Firebase storage
const MAX_BOOKS_PER_CROP = 1000;

export type FirebaseServiceResult<T> = {
  data?: T;
  error?: Error;
};

type CropData = {
  id: string;
  name: string;
  books: Book[];
  dateCreated: string;
  searchParams?: any;
  image?: string; // Now optional - will be populated from remoteImageUrl
  type: string;
  isDeleted?: boolean; // NEW
  lastEdited?: string; // NEW
};

/**
 * Ensures book data is Firestore-compatible.
 */
export function sanitizeBook(book: Book): Record<string, any> {
  return {
    Author: book.Author || "",
    Title: book.Title || "",
    CoverURL: book.CoverURL || "",
    notes: book.notes || "",
    status: book.status || "",
    openLibraryData: book.openLibraryData || {},
    humeLibraryData: book.humeLibraryData || {},
  };
}

// Global Firebase instances - will be updated when config changes
let currentDb: any;
let currentStorage: any;

// Function to update Firebase instances when config changes
export function updateFirebaseInstances(config: FirebaseConfig) {
  const { db, storage } = initializeFirebaseWithConfig(config);
  currentDb = db;
  currentStorage = storage;
}

// Helper to get current db instance
function getDb() {
  if (!currentDb) {
    // Fallback to default if not initialized
    const { db } = initializeFirebaseWithConfig({
      apiKey: "AIzaSyBJe0Y5Q_68CzSk3RRxemW5gmsMBOEsq_Q",
      authDomain: "librarydemo-489ea.firebaseapp.com",
      projectId: "librarydemo-489ea",
      storageBucket: "librarydemo-489ea.firebasestorage.app",
      messagingSenderId: "756911858032",
      appId: "1:756911858032:ios:e42d0e8486319070efafb5",
    });
    currentDb = db;
  }
  return currentDb;
}

// Helper to get current storage instance
function getStorageInstance() {
  if (!currentStorage) {
    // Fallback to default if not initialized
    const { storage } = initializeFirebaseWithConfig({
      apiKey: "AIzaSyBJe0Y5Q_68CzSk3RRxemW5gmsMBOEsq_Q",
      authDomain: "librarydemo-489ea.firebaseapp.com",
      projectId: "librarydemo-489ea",
      storageBucket: "librarydemo-489ea.firebasestorage.app",
      messagingSenderId: "756911858032",
      appId: "1:756911858032:ios:e42d0e8486319070efafb5",
    });
    currentStorage = storage;
  }
  return currentStorage;
}

/**
 * List all available crop set IDs.
 */
export async function getOnlineGardens(): Promise<
  FirebaseServiceResult<Garden[]>
> {
  try {
    const db = getDb();
    const idxRef = collection(db, CROP_SETS_INDEX);
    const snap = await getDocs(idxRef);

    const gardens: Garden[] = [];

    // Process each document into a Garden object
    for (const doc of snap.docs) {
      const data = doc.data();
      gardens.push({
        id: doc.id,
        name: data.name || doc.id,
        isProtected: !!data.isProtected,
        lastModified: data.lastModified
          ? data.lastModified.toDate().toISOString()
          : new Date().toISOString(),
        cropCount: data.cropCount || 0,
      });
    }

    return { data: gardens };
  } catch (error) {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }
}

/**
 * Load all crops in a named root collection (crop set).
 * Uses a metadata doc "_metadata" and items subcollection.
 * Filters out crops with isDeleted: true
 */
export async function loadCropsFromFirestore(
  collectionId: string,
): Promise<FirebaseServiceResult<CropData[]>> {
  try {
    // Reference metadata document
    const metaRef = doc(getDb(), collectionId, "_metadata");
    const metaSnap = await getDoc(metaRef);
    if (!metaSnap.exists()) {
      return { data: [] };
    }
    // Fetch items subcollection
    const itemsRef = collection(metaRef, "items");
    const itemsSnap = await getDocs(itemsRef);
    const crops = itemsSnap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          name: data.name || "",
          books: data.books || [],
          dateCreated: data.dateCreated || "",
          type: data.type || "",
          isDeleted: data.isDeleted || false,
          lastEdited: data.lastEdited || data.dateCreated || "",
          ...(data.searchParams && { searchParams: data.searchParams }),
          ...(data.image && { image: data.image }),
        };
      })
      // FILTER OUT DELETED CROPS - don't download them to local device
      .filter((crop) => !crop.isDeleted);

    return { data: crops };
  } catch (error) {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }
}

/**
 * Load all crops in a named root collection (crop set) FOR SYNC PURPOSES.
 * This version includes deleted crops so they can be properly synced and removed locally.
 */
export async function loadCropsFromFirestoreForSync(
  collectionId: string,
): Promise<FirebaseServiceResult<CropData[]>> {
  try {
    // Reference metadata document
    const metaRef = doc(getDb(), collectionId, "_metadata");
    const metaSnap = await getDoc(metaRef);
    if (!metaSnap.exists()) {
      return { data: [] };
    }
    // Fetch items subcollection
    const itemsRef = collection(metaRef, "items");
    const itemsSnap = await getDocs(itemsRef);
    const crops = itemsSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        name: data.name || "",
        books: data.books || [],
        dateCreated: data.dateCreated || "",
        type: data.type || "",
        isDeleted: data.isDeleted || false,
        lastEdited: data.lastEdited || data.dateCreated || "",
        ...(data.searchParams && { searchParams: data.searchParams }),
        ...(data.image && { image: data.image }),
      };
    });
    // DO NOT FILTER - return all crops including deleted ones for sync

    return { data: crops };
  } catch (error) {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }
}

export async function deleteOnlineGarden(
  collectionId: string,
): Promise<FirebaseServiceResult<void>> {
  try {
    // First delete all the items in the subcollection
    const metaRef = doc(getDb(), collectionId, "_metadata");
    const itemsRef = collection(metaRef, "items");
    const itemsSnap = await getDocs(itemsRef);

    // Use batches to delete items efficiently
    let batch = writeBatch(getDb());
    let count = 0;
    const MAX_BATCH = 500;

    for (const docSnap of itemsSnap.docs) {
      batch.delete(doc(itemsRef, docSnap.id));
      count++;
      if (count >= MAX_BATCH) {
        await batch.commit();
        batch = writeBatch(getDb());
        count = 0;
      }
    }

    if (count > 0) {
      await batch.commit();
    }

    // Now delete the metadata document
    await deleteDoc(metaRef);

    // Finally, remove from the crop sets index
    await deleteDoc(doc(getDb(), CROP_SETS_INDEX, collectionId));

    return { data: undefined };
  } catch (error) {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }
}
/**
 * Load crops from Firestore and dispatch them to the reducer.
 * This integrates directly with the reducer pattern.
 * Filters out deleted crops.
 */
export async function loadCropsWithReducer(
  collectionId: string,
  dispatch: Function,
): Promise<FirebaseServiceResult<void>> {
  try {
    // Use the existing function to fetch data (already filters deleted crops)
    const result = await loadCropsFromFirestore(collectionId);

    if (result.error) {
      throw result.error;
    }

    // Process the crops to ensure they have consistent properties
    // Note: deleted crops are already filtered out by loadCropsFromFirestore
    const processedCrops = (result.data || []).map((crop) => ({
      ...crop,
      isDirty: false,
      isLocalOnly: false,
    }));

    // Dispatch to the reducer instead of directly setting state
    dispatch(actions.setCrops(processedCrops));

    // Also mark all crops as clean in the reducer
    processedCrops.forEach((crop) => {
      dispatch(actions.markCropClean(crop.id));
    });

    return { data: undefined };
  } catch (error) {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }
}

/**
 * Overwrite all crops in a named root collection (crop set).
 */
// Update function signature to accept displayName
export async function saveCropsToFirestore(
  crops: Crop[],
  garden: Garden | string,
): Promise<FirebaseServiceResult<void>> {
  try {
    const collectionId = typeof garden === "string" ? garden : garden.id;
    const displayName = typeof garden === "string" ? undefined : garden.name;

    // Filter out crops with too many books (all platforms)
    let cropsToSave = crops;

    const oversizedCrops: string[] = [];
    cropsToSave = crops.filter((crop) => {
      const bookCount = crop.books?.length || 0;
      if (bookCount > MAX_BOOKS_PER_CROP) {
        oversizedCrops.push(`${crop.name} (${bookCount} books)`);
        return false;
      }
      return true;
    });

    if (oversizedCrops.length > 0) {
      console.warn(
        `Firebase limit: Skipping ${oversizedCrops.length} crops with >${MAX_BOOKS_PER_CROP} books:`,
        oversizedCrops,
      );
    }

    console.log(
      `Saving ${cropsToSave.length}/${crops.length} crops to Firebase (${
        crops.length - cropsToSave.length
      } skipped due to size)`,
    );

    // Process crops and prepare for Firebase (use remoteImageUrl if available)
    const cropsWithImages = cropsToSave.map((crop) => {
      // Map remoteImageUrl to image field for Firebase
      const imageForFirebase = crop.remoteImageUrl || undefined;
      return { ...crop, image: imageForFirebase };
    });

    const metaRef = doc(getDb(), collectionId, "_metadata");
    const metaSnap = await getDoc(metaRef);
    const existingName = metaSnap.exists() ? metaSnap.data().name : null;
    const nameToUse = displayName || existingName || collectionId;

    // Count only non-deleted crops for metadata
    const activeCropCount = cropsWithImages.filter((c) => !c.isDeleted).length;

    await setDoc(
      metaRef,
      {
        id: collectionId,
        name: nameToUse,
        lastModified: serverTimestamp(),
        cropCount: activeCropCount, // Only count active crops
      },
      { merge: true },
    );

    let batch = writeBatch(getDb());
    let ops = 0;
    const MAX_BATCH = 50;

    const existing = await getDocs(collection(metaRef, "items"));
    const processed = new Set<string>();

    // Add or update each crop (including deleted ones - they need the isDeleted flag in Firestore)
    for (const c of cropsWithImages) {
      if (ops >= MAX_BATCH) {
        await batch.commit();
        batch = writeBatch(getDb());
        ops = 0;
      }

      const cropRef = doc(metaRef, "items", c.id);

      // Include ALL crop data, including isDeleted and lastEdited flags
      const cropData = sanitizeForFirestore({
        id: c.id,
        name: c.name || "",
        books: c.books || [],
        dateCreated: c.dateCreated || "",
        type: c.type || "",
        isDeleted: c.isDeleted || false, // IMPORTANT: Include deletion status
        lastEdited: c.lastEdited || c.dateCreated || "", // Include edit timestamp
        ...(c.searchParams && { searchParams: c.searchParams }),
        ...(c.image && { image: c.image }),
      });

      batch.set(cropRef, cropData);
      processed.add(c.id);
      ops++;
    }

    // Delete crops that existed remotely but are no longer in our local set
    // (This handles hard deletion of crops that were completely removed)
    for (const d of existing.docs) {
      if (!processed.has(d.id)) {
        if (ops >= MAX_BATCH) {
          await batch.commit();
          batch = writeBatch(getDb());
          ops = 0;
        }
        batch.delete(d.ref);
        ops++;
      }
    }

    if (ops > 0) {
      await batch.commit();
    }

    return { data: undefined };
  } catch (error) {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }
}

export async function getGardenMetadata(
  collectionId: string,
): Promise<
  FirebaseServiceResult<{ id: string; name: string; isProtected: boolean }>
> {
  try {
    const metaRef = doc(getDb(), collectionId, "_metadata");
    const metaSnap = await getDoc(metaRef);

    if (!metaSnap.exists()) {
      return {
        data: { id: collectionId, name: collectionId, isProtected: false },
      };
    }

    const data = metaSnap.data();
    return {
      data: {
        id: collectionId,
        name: data.name || collectionId,
        isProtected: !!data.isProtected, // Convert to boolean
      },
    };
  } catch (error) {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }
}

export async function verifyPassword(
  gardenId: string,
  password: string,
): Promise<FirebaseServiceResult<boolean>> {
  try {
    // Get the metadata document
    const metaRef = doc(getDb(), gardenId, "_metadata");
    const metaSnap = await getDoc(metaRef);

    if (!metaSnap.exists()) {
      return { data: false };
    }

    const data = metaSnap.data();

    // If garden is not password protected, return true
    if (!data.isProtected) {
      return { data: true };
    }

    // Compare passwords
    return { data: data.password === password };
  } catch (error) {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }
}

/**
 * Add a single new crop to a named root collection.
 */
export async function addCropToFirestore(
  crop: Crop,
  collectionId: string,
): Promise<FirebaseServiceResult<void>> {
  try {
    // Check crop size before saving (all platforms)
    const bookCount = crop.books?.length || 0;
    if (bookCount > MAX_BOOKS_PER_CROP) {
      console.warn(
        `Firebase limit: Skipping crop '${crop.name}' with ${bookCount} books (>${MAX_BOOKS_PER_CROP} limit)`,
      );
      return {
        error: new Error(
          `Crop '${crop.name}' has ${bookCount} books, which exceeds the limit of ${MAX_BOOKS_PER_CROP} books. Please reduce the number of books in this crop.`,
        ),
      };
    }

    const metaRef = doc(getDb(), collectionId, "_metadata");
    const itemRef = doc(collection(metaRef, "items"), crop.id);

    // Map Crop to CropData for Firebase
    const cropData: CropData = {
      id: crop.id,
      name: crop.name,
      books: crop.books,
      dateCreated: crop.dateCreated,
      type: crop.type,
      image: crop.remoteImageUrl,
      searchParams: crop.searchParams,
      isDeleted: crop.isDeleted,
      lastEdited: crop.lastEdited,
    };

    // Sanitize books and then deep sanitize the entire object
    const sanitizedCrop = sanitizeForFirestore({
      ...cropData,
      books: cropData.books.map((b) => sanitizeBook(b)),
    });

    await setDoc(itemRef, sanitizedCrop);

    // Update metadata
    const metaSnap = await getDoc(metaRef);
    if (metaSnap.exists()) {
      await updateDoc(metaRef, {
        lastModified: serverTimestamp(),
        cropCount: (metaSnap.data()?.cropCount || 0) + 1,
      });
    } else {
      await setDoc(metaRef, {
        id: collectionId,
        name: collectionId,
        lastModified: serverTimestamp(),
        cropCount: 1,
        isCollection: true,
      });
    }
    return { data: undefined };
  } catch (error) {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }
}

/**
 * Update an existing crop in a named root collection.
 */
export async function updateCropInFirestore(
  crop: Crop,
  collectionId: string,
): Promise<FirebaseServiceResult<void>> {
  try {
    // Check crop size before updating (all platforms)
    const bookCount = crop.books?.length || 0;
    if (bookCount > MAX_BOOKS_PER_CROP) {
      console.warn(
        `Firebase limit: Cannot update crop '${crop.name}' with ${bookCount} books (>${MAX_BOOKS_PER_CROP} limit)`,
      );
      return {
        error: new Error(
          `Crop '${crop.name}' has ${bookCount} books, which exceeds the limit of ${MAX_BOOKS_PER_CROP} books. Please reduce the number of books in this crop before syncing.`,
        ),
      };
    }

    // Map Crop to CropData for Firebase (use remoteImageUrl if available)
    const cropToSave: CropData = {
      id: crop.id,
      name: crop.name,
      books: crop.books,
      dateCreated: crop.dateCreated,
      type: crop.type,
      image: crop.remoteImageUrl,
      searchParams: crop.searchParams,
      isDeleted: crop.isDeleted,
      lastEdited: crop.lastEdited,
    };

    const metaRef = doc(getDb(), collectionId, "_metadata");
    const cropRef = doc(collection(metaRef, "items"), cropToSave.id);

    const booksWithoutUndefined = cropToSave.books.map((b) => sanitizeBook(b));
    const sanitizedCrop = sanitizeForFirestore({
      ...cropToSave,
      books: booksWithoutUndefined,
    });

    await setDoc(cropRef, sanitizedCrop);
    await updateDoc(metaRef, { lastModified: serverTimestamp() });

    return { data: undefined };
  } catch (error) {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }
}

/**
 * Delete a crop from a named root collection.
 */
export async function deleteCropFromFirestore(
  cropId: string,
  collectionId: string,
): Promise<FirebaseServiceResult<void>> {
  try {
    const metaRef = doc(getDb(), collectionId, "_metadata");
    const cropRef = doc(collection(metaRef, "items"), cropId);
    await deleteDoc(cropRef);
    // Adjust metadata count
    const metaSnap = await getDoc(metaRef);
    await updateDoc(metaRef, {
      lastModified: serverTimestamp(),
      cropCount: Math.max(0, (metaSnap.data()?.cropCount || 1) - 1),
    });
    return { data: undefined };
  } catch (error) {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }
}

/**
 * Create a new empty crop set as a root collection and index it.
 */
export async function createOnlineGarden(
  collectionId: string,
  displayName?: string,
  password?: string, // New optional password parameter
): Promise<FirebaseServiceResult<void>> {
  try {
    const collRef = collection(getDb(), collectionId);
    const exists = await getDocs(query(collRef, limit(1)));
    if (!exists.empty) return { data: undefined };

    // Use provided displayName or fall back to collectionId
    const name = displayName || collectionId;

    // Create metadata object
    const metadataObj: any = {
      id: collectionId,
      name: name,
      lastModified: serverTimestamp(),
      cropCount: 0,
      isCollection: true,
    };

    // Add password property if provided
    if (password && password.trim() !== "") {
      metadataObj.isProtected = true;
      metadataObj.password = password;
    }

    // Create metadata
    const metaRef = doc(collRef, "_metadata");
    await setDoc(metaRef, metadataObj);

    // Index this set with protection information
    const indexObj: any = {
      id: collectionId,
      name: name,
    };

    // Add isProtected flag to index (but not the password itself)
    if (password && password.trim() !== "") {
      indexObj.isProtected = true;
    }

    await setDoc(doc(getDb(), CROP_SETS_INDEX, collectionId), indexObj);

    return { data: undefined };
  } catch (error) {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }
}

// Storage helpers
export async function uploadCropImage(
  docId: string,
  cropId: string,
  uri: string,
): Promise<string> {
  return uploadCropImageWithStorage(getStorageInstance(), docId, cropId, uri);
}

/**
 * Upload a crop image using the global Firebase project from authConfig.
 * This is used by Social Tile generation to ensure all newly created images
 * land in the single shared storage project regardless of selected tenancy.
 */
export async function uploadCropImageGlobal(
  docId: string,
  cropId: string,
  uri: string,
): Promise<string> {
  const { storage } = initializeFirebaseWithConfig(AUTH_FIREBASE_CONFIG);
  return uploadCropImageWithStorage(storage, docId, cropId, uri);
}

async function uploadCropImageWithStorage(
  storage: ReturnType<typeof getStorage>,
  docId: string,
  cropId: string,
  uri: string,
): Promise<string> {
  console.log(`Starting image upload for crop ${cropId}, URI: ${uri}`);

  let ext = "jpg"; // Default fallback
  let fetchUri = uri;

  try {
    // Handle different URI formats and extract extension
    if (
      uri.startsWith("content://") ||
      uri.startsWith("ph://") ||
      uri.startsWith("file://")
    ) {
      // Mobile URIs - use default extension
      console.log("Detected mobile URI format, using default .jpg extension");
      ext = "jpg";
    } else if (uri.includes("?")) {
      // Remove query parameters for extension detection
      const cleanUri = uri.split("?")[0];
      const extractedExt = cleanUri.split(".").pop()?.toLowerCase();
      if (
        extractedExt &&
        ["jpg", "jpeg", "png", "webp", "gif"].includes(extractedExt)
      ) {
        ext = extractedExt;
      }
      console.log(`Extracted extension from URI with params: ${ext}`);
    } else {
      const extractedExt = uri.split(".").pop()?.toLowerCase();
      if (
        extractedExt &&
        ["jpg", "jpeg", "png", "webp", "gif"].includes(extractedExt)
      ) {
        ext = extractedExt;
      }
      console.log(`Extracted extension from URI: ${ext}`);
    }

    const storageRef = ref(storage, `cropImages/${docId}/${cropId}.${ext}`);
    console.log(`Storage path: cropImages/${docId}/${cropId}.${ext}`);

    // Fetch the image
    console.log("Fetching image from URI...");
    const res = await fetch(fetchUri);

    if (!res.ok) {
      throw new Error(`Failed to fetch image: ${res.status} ${res.statusText}`);
    }

    const blob = await res.blob();
    console.log(`Fetched blob - size: ${blob.size} bytes, type: ${blob.type}`);

    // Validate blob
    if (blob.size === 0) {
      throw new Error("Fetched image blob is empty");
    }

    if (blob.size > 10 * 1024 * 1024) {
      // 10MB limit
      throw new Error("Image file is too large (>10MB)");
    }

    // Update extension based on actual blob type if available
    if (blob.type) {
      let detectedExt = ext; // Keep current as fallback

      if (blob.type.includes("jpeg") || blob.type.includes("jpg")) {
        detectedExt = "jpg";
      } else if (blob.type.includes("png")) {
        detectedExt = "png";
      } else if (blob.type.includes("webp")) {
        detectedExt = "webp";
      } else if (blob.type.includes("gif")) {
        detectedExt = "gif";
      }

      if (detectedExt !== ext) {
        console.log(
          `Updated extension based on blob type: ${detectedExt} (was ${ext})`,
        );
        ext = detectedExt;
        // Update storage reference with correct extension
        const updatedStorageRef = ref(
          storage,
          `cropImages/${docId}/${cropId}.${ext}`,
        );

        console.log("Uploading image blob to Firebase Storage...");
        await uploadBytes(updatedStorageRef, blob);

        const downloadURL = await getDownloadURL(updatedStorageRef);
        console.log(
          `Successfully uploaded image! Download URL: ${downloadURL}`,
        );

        return downloadURL;
      }
    }

    // Upload with original extension
    console.log("Uploading image blob to Firebase Storage...");
    await uploadBytes(storageRef, blob);

    const downloadURL = await getDownloadURL(storageRef);
    console.log(`Successfully uploaded image! Download URL: ${downloadURL}`);

    return downloadURL;
  } catch (error) {
    console.error("Error uploading crop image:", error);
    console.error("Failed URI:", uri);
    console.error("Document ID:", docId);
    console.error("Crop ID:", cropId);

    // Re-throw with more context
    throw new Error(
      `Failed to upload image for crop ${cropId}: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }
}

export async function removeCropImage(docId: string, cropId: string) {
  const storage = getStorageInstance();
  // FIXED: Try multiple extensions since we don't know which one was used
  const possibleExtensions = ["jpg", "jpeg", "png", "webp"];

  for (const ext of possibleExtensions) {
    const storageRef = ref(storage, `cropImages/${docId}/${cropId}.${ext}`);
    try {
      await deleteObject(storageRef);
      console.log(`Successfully deleted image with extension: ${ext}`);
      return; // Exit after successful deletion
    } catch (error) {
      // Continue to next extension
      console.log(`No image found with extension: ${ext}`);
    }
  }

  console.log(`No crop image found for ${cropId} in any common format`);
}

export async function renameOnlineGarden(
  collectionId: string,
  newDisplayName: string,
): Promise<FirebaseServiceResult<void>> {
  try {
    // Only update the metadata document within the collection
    const metaRef = doc(getDb(), collectionId, "_metadata");

    // Update metadata with new name, but preserve ID
    await setDoc(
      metaRef,
      {
        name: newDisplayName,
        lastModified: serverTimestamp(),
      },
      { merge: true }, // Use merge to keep existing fields
    );

    // Also update the index entry to keep display name consistent
    await setDoc(
      doc(getDb(), CROP_SETS_INDEX, collectionId),
      {
        id: collectionId, // Keep the same ID
        name: newDisplayName, // Only update name
      },
      { merge: true },
    );

    return { data: undefined };
  } catch (error) {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }
}

/**
 * Deeply sanitizes an object for Firestore by removing all undefined values
 * and replacing them with nulls or removing them entirely.
 */
export function sanitizeForFirestore(data: any): any {
  // Handle null or undefined input
  if (data === undefined) {
    return null;
  }

  if (data === null || typeof data !== "object") {
    return data;
  }

  // Handle arrays
  if (Array.isArray(data)) {
    return data.map((item) => sanitizeForFirestore(item));
  }

  // Handle objects
  const sanitized: Record<string, any> = {};
  for (const [key, value] of Object.entries(data)) {
    if (value !== undefined) {
      sanitized[key] = sanitizeForFirestore(value);
    }
  }

  return sanitized;
}

/**
 * Load chart configurations from Firebase for a specific garden
 */
export async function loadChartsFromFirestore(
  gardenId: string,
): Promise<FirebaseServiceResult<any[]>> {
  try {
    const chartsCollectionRef = collection(
      getDb(),
      gardenId,
      "_charts",
      "items",
    );
    const querySnapshot = await getDocs(chartsCollectionRef);

    const charts: any[] = [];
    querySnapshot.forEach((doc) => {
      charts.push({
        id: doc.id,
        ...doc.data(),
      });
    });

    return { data: charts };
  } catch (error) {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }
}

/**
 * Save chart configurations to Firebase for a specific garden
 */
export async function saveChartsToFirestore(
  gardenId: string,
  charts: any[],
): Promise<FirebaseServiceResult<void>> {
  try {
    const chartsCollectionRef = collection(
      getDb(),
      gardenId,
      "_charts",
      "items",
    );

    // Use batch operations for better performance
    const batch = writeBatch(getDb());

    for (const chart of charts) {
      const chartDoc = doc(chartsCollectionRef, chart.id);
      const sanitizedChart = sanitizeForFirestore(chart);
      batch.set(chartDoc, sanitizedChart);
    }

    await batch.commit();

    // Update metadata
    const metadataDoc = doc(getDb(), gardenId, "_charts");
    await setDoc(metadataDoc, {
      chartCount: charts.length,
      lastModified: new Date().toISOString(),
    });

    return { data: undefined };
  } catch (error) {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }
}

/**
 * Batch delete multiple crops from Firestore efficiently
 */
export async function batchDeleteCropsFromFirestore(
  cropIds: string[],
  collectionId: string,
): Promise<FirebaseServiceResult<void>> {
  try {
    if (cropIds.length === 0) {
      return { data: undefined };
    }

    console.log(
      `Batch deleting ${cropIds.length} crops from Firestore collection ${collectionId}`,
    );

    const db = getDb();

    // Delete in batches of 500 (Firestore limit)
    const BATCH_SIZE = 500;
    for (let i = 0; i < cropIds.length; i += BATCH_SIZE) {
      const batchIds = cropIds.slice(i, i + BATCH_SIZE);

      // Delete each crop's document
      await Promise.all(
        batchIds.map(async (cropId) => {
          try {
            const cropDocRef = doc(db, collectionId, "items", cropId);
            await deleteDoc(cropDocRef);
            console.log(`Deleted crop ${cropId} from Firestore`);
          } catch (error) {
            console.error(`Failed to delete crop ${cropId}:`, error);
            // Continue with other deletions
          }
        }),
      );
    }

    console.log(
      `Successfully batch deleted ${cropIds.length} crops from Firestore`,
    );
    return { data: undefined };
  } catch (error) {
    console.error("Error in batch delete:", error);
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }
}

/**
 * Delete a specific chart from Firebase
 */
export async function deleteChartFromFirestore(
  gardenId: string,
  chartId: string,
): Promise<FirebaseServiceResult<void>> {
  try {
    const chartDoc = doc(getDb(), gardenId, "_charts", "items", chartId);
    await deleteDoc(chartDoc);

    return { data: undefined };
  } catch (error) {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }
}
