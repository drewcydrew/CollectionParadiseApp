import { SearchParams } from "../context/SavedCrops";
import { FindStatusType } from "../api";
import { NavigatorScreenParams } from "@react-navigation/native";
import type { ResultsByTargetParams, ResultsParams } from "../api/results";
import type { WeedingAnyQuery } from "../api/weedingSearch";
import type { HealthReason } from "./healthReason";
export { HEALTH_REASON_LABELS, HEALTH_REASON_ORDER } from "./healthReason";
export type { HealthReason } from "./healthReason";

/**
 * UserAccount — represents an authenticated user within a tenancy.
 * Populated from the /auth/me endpoint after login or token validation.
 */
export interface UserAccount {
  userId: string;
  username: string; // Email or handle used to log in
  displayName: string; // Human-readable name shown in the UI
  createdAt: string; // ISO timestamp of account creation
}

/** Public user record returned by GET /users for recipient selectors. */
export interface NotifyRecipientUser {
  // Keep this aligned with Firebase auth UID during the users.firebase_id
  // migration so sharing selectors remain compatible with existing routes.
  userId: string;
  email: string;
  displayName: string;
}

export type ListScreenParams = {
  editMode?: boolean;
  listId?: string;
  searchParams?: SearchParams;
  listName?: string;
  items?: Item[];
};

export type TabParamList = {
  Garden: undefined;
  Weed: ListScreenParams | undefined;
  Find: ListScreenParams | undefined;
  Cultivate: CultivateScreenParams | undefined;
  Analysis: AnalyzeScreenParams | undefined;
  Targets: AnalysisTargetsScreenParams | undefined;
  TransferTargets: undefined;
  Shelf: ShelfScreenParams | undefined;
  Acquisition: AcquisitionScreenParams | undefined;
  Harvest:
    | {
        cropId?: string;
        gardenId?: string;
        clearFilters?: boolean;
      }
    | undefined;
  /*Harvest: {
    crop: Crop;
    isNewCrop?: boolean;
  };*/
  Transfer: ListScreenParams | undefined;
};

/** Outcome of the most recent crop refresh. */
export interface CropRefreshResult {
  added: number;
  removed: number;
  kept: number;
  /** Live (non-deleted) books in the crop after the refresh. */
  total: number;
  /** Books the user had deleted that were brought back (reset mode only). */
  restored?: number;
  /** Matching books whose status / notes / selection were cleared (reset mode only). */
  reset?: number;
}

/**
 * Everything needed to re-run the cultivation that produced a crop.
 * Stored on the crop so it can be refreshed from HarvestScreen / GardenScreen.
 * The server URL is intentionally excluded (device / tenant specific).
 */
interface CropCultivationBase {
  version: 1;
  /** Whether checkout history was fetched when the crop was saved. */
  fetchCheckoutHistory: boolean;
  /** Human-readable description of the criteria. */
  summary: string;
  createdAt: string;
  lastRefreshedAt: string;
  lastRefreshResult?: CropRefreshResult;
}

/** How a search-based crop's books were loaded, then filtered in the preview. */
interface SearchCropBase extends CropCultivationBase {
  mode: "weeding" | "find" | "transfer";
  /** "aggregated" = top-N title rows (top / verbose in the request); "lite" = full preview + barcode hydration. */
  fetchMode: "lite" | "aggregated";
  /** Client-side filters the user had applied to the preview before saving. */
  clientFilters: {
    /** Status badge keys that were switched off (e.g. "on-loan", "holds"). */
    hiddenStatuses: string[];
    /** Selected copy-count filters (1 = one copy, 2 = multiple copies). Empty = all. */
    copyFilters: number[];
  };
}

/** Search-based crops (CultivateScreen). `kind` is absent on crops saved before target crops existed. */
export interface SearchCropCultivation extends SearchCropBase {
  kind?: undefined;
  /** Exact request parameters sent to the results API when the crop was created. */
  query: ResultsParams;
}

/**
 * Crops from a search that matched any of the weeding filters. There is no `query`, so app
 * versions that predate this kind offer no refresh. They would otherwise require every
 * filter and remove most of the books.
 */
export interface AnySearchCropCultivation extends SearchCropBase {
  kind: "weeding-any";
  /** Exact request parameters sent to /weeding-search when the crop was created. */
  anyQuery: WeedingAnyQuery;
}

/** Crops created from TargetsSummaryChart (AnalysisTargetsScreen) via /results-by-target. */
export interface TargetCropCultivation extends CropCultivationBase {
  kind: "target";
  /** Request parameters sent to /results-by-target (comma-joined codes, as in ResultsByTargetParams). */
  targetQuery: ResultsByTargetParams;
}

export type CropCultivation =
  | SearchCropCultivation
  | AnySearchCropCultivation
  | TargetCropCultivation;

/**
 * Crop Type
 *
 * Represents a collection of books (a "crop") in the application.
 *
 * IMAGE FLOW:
 * 1. Creation: New crops have NO images (all image fields undefined)
 * 2. Generation: When user generates an image (device/camera/collage):
 *    - localImageUri: Set to file path (file://)
 *    - imageNeedsUpload: Set to true
 *    - remoteImageUrl: Remains undefined
 *    - Badge displays on image thumbnail indicating "local only"
 * 3. Sync: When crop is synced to cloud:
 *    - Local image is uploaded to Firebase Storage
 *    - remoteImageUrl: Set to Firebase URL (https://)
 *    - imageNeedsUpload: Set to false
 *    - Badge is removed from thumbnail
 * 4. Display: Uses localImageUri if available, falls back to remoteImageUrl
 *
 * This ensures local-first editing with cloud backup.
 */
export type Crop = {
  id: string;
  name: string;
  books: Book[];
  dateCreated: string;
  type: string; // Make sure this is required, not optional
  searchParams?: SearchParams;
  /** Cultivation criteria that produced this crop. Present only on crops that can be refreshed. */
  cultivation?: CropCultivation;
  /** Local file system path (file://). Set when image is generated/selected locally. */
  localImageUri?: string;
  /** Firebase Storage URL (https://). Set when local image is uploaded to cloud. */
  remoteImageUrl?: string;
  /** True when localImageUri exists but has not been uploaded to Firebase Storage yet. */
  imageNeedsUpload?: boolean;
  /** User-entered notes for the crop. */
  notes?: string;
  /** Optional recipient marker set from notify flow (local-only for now). */
  notifiedTarget?: string;
  isDirty?: boolean;
  isLocalOnly?: boolean;
  isDeleted?: boolean; // NEW: Flag for soft deletion
  lastEdited?: string; // NEW: ISO timestamp of last edit
  lastSyncedAt?: string; // ISO timestamp of last successful sync to database (enables delta download)
  /** userId of the user who created this crop. Set on createAndLoadCrop when logged in. */
  createdBy?: string;
  /** Display name of the creator (denormalised for display without extra requests). */
  createdByName?: string;
  /** userId of the user who last edited this crop. Updated on every crop metadata save. */
  lastEditedBy?: string;
  /** Display name of last editor (denormalised). */
  lastEditedByName?: string;
  /** Snapshot of the SocialTile template settings last used to generate this crop's image. */
  tileTemplate?: Record<string, unknown>;
};

/**
 * Get the display image URI for a crop.
 *
 * Priority: localImageUri → remoteImageUrl → null
 *
 * This gives precedence to local images (allowing local-first editing)
 * while falling back to cloud images if no local image exists.
 * When imageNeedsUpload is true, a badge should be shown on the display.
 */
export function getCropDisplayImage(crop: Crop): string | null {
  return crop.localImageUri || crop.remoteImageUrl || null;
}

export type RootStackParamList = {
  Login: undefined;
  Splash: undefined;
  Visualise: { crop: Crop };
  MainTabs: NavigatorScreenParams<TabParamList>;
  SettingsStack: undefined;
  ExcludedTitles: undefined;
  Shelf: ShelfScreenParams | undefined;
  Acquisition: AcquisitionScreenParams | undefined;
  HarvestDev: {
    cropId: string;
    returnedBooks?: Book[];
    returnTimestamp?: number;
    clearFilters?: boolean;
  };
  Results: {
    items: Item[];
    collectionName: string | null;
    searchParams?: SearchParams;
    editListId?: string;
    showModal?: boolean;
  };
  ResultsNew: {
    collectionName: string | null;
    searchParams?: SearchParams;
    editListId?: string;
    showModal?: boolean;
  };

  Harvest: {
    cropId: string;
    isNewCrop?: boolean;
    clearFilters?: boolean;
  };
  Transfer: ListScreenParams;
  GenerateCoverScreen: {
    crop: Crop;
    returnTo?: "Harvest" | "default"; // Keep this for behavior control
  };
  GenerateCoverScreenDev: {
    crop: Crop;
    returnTo?: "HarvestDev" | "default"; // Updated to match actual usage
  };
  SocialTileScreen: {
    crop: Crop;
    books?: Book[];
    returnTo?: string;
  };
  Weed: ListScreenParams;
  Privacy: undefined;
  BarcodeScannerScreen: {
    crop: Crop;
    // Remove function parameters to avoid serialization warnings
  };
  CropEdit: {
    crop: Crop;
  };
  Support: undefined;
  ReadMe: undefined;
  ExportScreen: {
    cropId: string;
  };
  ShareScreen: {
    gardenId: string;
    cropId: string;
  };
};

export interface Garden {
  id: string; // Unique identifier
  name: string; // Display name
  isProtected?: boolean; // Whether it has password protection
  lastModified?: string; // ISO timestamp of last modification (legacy field)
  cropCount?: number; // Number of crops in the garden
  storageType?: "firebase" | "database"; // Backend storage system (firebase deprecated, database preferred)
  source?: "local" | "database" | "firebase" | "both"; // Where the garden currently exists
  needsSync?: boolean; // Indicates local changes need uploading (legacy field)
  lastSyncedToDatabase?: string; // ISO timestamp of last database sync
  createdDate?: string; // ISO timestamp of creation
  lastEditedDate?: string; // ISO timestamp of last edit (used for conflict resolution in sync)
  isDirty?: boolean; // Garden has local changes that need syncing to database
  /** userId of the garden owner. Set when created while logged in. Undefined = legacy/anonymous. */
  ownedBy?: string;
  /**
   * Visibility of the garden when synced online.
   * - "private": only the owner can see it
   * - "shared" (default for newly created gardens): visible to all users in the tenancy
   * Legacy gardens with no ownedBy are treated as "shared" by the server.
   */
  visibility?: "private" | "shared";
  /** userId of the user who created this garden. Populated from created_by column. */
  createdBy?: string;
  /** Display name of the user who created this garden. Populated from created_by_display_name column. */
  createdByName?: string;
}

export interface Item {
  Item_Library_Code?: string;
  Item_Barcode?: string;
  Item_Call_Number?: string;
  Item_Collection?: string;
  Item_Type?: string;
  Item_Status?: string;
  Catalog_Title?: string;
  Catalog_Author?: string | null;
  Item_Category1?: string;
  Item_Category2?: string;
  Item_Category3?: string;
  Item_Category4?: string;
  Item_Category5?: string;
  Item_Created_Date?: string;
  Item_Last_Activity_Date?: string;
  Item_Legacy_Total_Charges?: number;
  Status?: string;
  notes?: string;
  Item_isbn?: string;
  Cover_Image_URL?: string;

  OpenLibrary_ID?: string;
  OpenLibrary_Edition_Key?: string;
  OpenLibrary_Work_Key?: string;
  OpenLibrary_Cover_ID?: string;
  OpenLibrary_Published_Date?: string;
  OpenLibrary_Publisher?: string;
  OpenLibrary_Author?: string;
  OpenLibrary_Subjects?: string | string[];
  OpenLibrary_Description?: string;
  OpenLibrary_Page_Count?: number;
  //OpenLibrary_Source?: "openlibrary" | "google" | null;

  // Legacy fields
  //book_id?: number | string;
  //book_name?: string;
  //book_location?: string;
}

export interface PruneParams {
  date: string;

  libraryCode: string;
}

export interface WeedParams {
  date: string;
  libraryCode: string;
  minCharges?: number;
}

// New interface for chart data that includes availability information
/*interface ChartWithAvailability extends ChartData {
  includedItems: number;
  excludedItems: number;
  onLoanItems: number; // New field
  availableItems: number; // New field
  itemsByCategory: {
    category: string;
    count: number;
    onLoan?: number; // New field
    available?: number; // New field
    percentage: number;
    color: string;
  }[];
}*/

/**
 * Book Type
 *
 * Represents a single book item in a crop (collection).
 *
 * DIRTY TRACKING STRATEGY:
 * To minimize unnecessary database syncs, only MANUAL USER CHANGES should mark books as dirty:
 *
 * Properties that SHOULD mark book as dirty (set isDirty=true, lastEdited=timestamp):
 * - includeProcessing: User checkbox selection
 * - status: User marks as Found/Missing/Unknown
 * - notes: User-entered comments
 * - deleted: User deletions (soft delete)
 * - Author/Title/CoverURL: When enriched via user-initiated "Get Covers" or "Get Metadata"
 *
 * Properties that SHOULD mark book as dirty (LOCAL-only persistence, not remote-synced):
 * - isOnlyCopy: Calculated from availability API and saved to SQLite so it persists
 *   between sessions, but never pushed to the remote endpoint (skipDirty=false, but
 *   excluded from syncToDatabase payloads). Recalculated only for books that lack it.
 *
 * Properties that should NOT mark book as dirty (computed/session-only):
 * - isOnLoan: Fetched from API each session
 * - isLoadingIsbn/isLoadingCover/isLoadingMetadata: Transient loading states
 * - isbnLookupAttempted/coverLookupAttempted/metadataLookupAttempted: Session flags
 *
 * This strategy prevents all books from being marked as changed after app relaunch,
 * which was causing excessive network traffic during sync operations.
 */
export interface Book {
  // Library metadata
  Author: string;
  Title: string;
  CoverURL?: string;
  notes?: string;
  status?: statusType;
  includeProcessing?: boolean; // This is now officially part of the Book type
  isOnLoan?: boolean;

  // NEW: Track data source
  dataSource?: "openLibrary" | "googleBooks" | "syndetics" | "manual" | null;

  // NEW: Loading states for individual books
  isLoadingIsbn?: boolean;
  isLoadingCover?: boolean;
  isLoadingMetadata?: boolean;

  isbnLookupAttempted?: boolean;
  coverLookupAttempted?: boolean;
  metadataLookupAttempted?: boolean;

  // Persisted availability data
  isOnlyCopy?: boolean; // Calculated once and stored - true if totalQuantity === 1 across all libraries

  // Locally persisted checkout history. Only checkoutHistory (item) and titlePresence sync to the
  // server; titleCheckoutHistory and authorCheckoutHistory stay local.
  checkoutHistory?: MonthlyCount[]; // Monthly checkout counts fetched via the detailed barcode lookup; synced in the server's title_checkout_history column (legacy name)
  titlePresence?: TitlePresence; // Per-title availability and checkout counts by library/location; synced as title_presence
  isLoadingCheckoutHistory?: boolean; // Transient loading flag — always reset on load, never persisted
  titleCheckoutHistory?: MonthlyCount[]; // Monthly checkout counts aggregated across all copies for this title; local only
  titleCheckoutTotalItems?: number; // Number of distinct items behind titleCheckoutHistory; persisted with it
  isLoadingTitleCheckoutHistory?: boolean; // Transient loading flag for title history — always reset on load, never persisted
  authorCheckoutHistory?: MonthlyCount[]; // Monthly checkout counts aggregated across all titles for this author
  authorCheckoutTotalItems?: number; // Number of distinct items behind authorCheckoutHistory; persisted with it
  isLoadingAuthorCheckoutHistory?: boolean; // Transient loading flag for author history — always reset on load, never persisted

  // Edit tracking
  lastEdited?: string; // ISO timestamp of last edit - only set for manual user changes
  deleted?: boolean; // Soft-delete flag for tombstone deletions
  isDirty?: boolean; // True when book has local changes that need to be synced to database (manual edits only)
  isSynced?: boolean; // True when this version of the book has been confirmed uploaded to the server

  // Nested data objects
  openLibraryData?: PublicData; // Public metadata; saved to SQLite as one JSON blob and synced as public_data (ISBN also in the isbn column)
  humeLibraryData?: HumeLibraryData;

  // Why the item was added to an analysis crop (saved locally and synced to the server)
  healthReasons?: HealthReason[];

  // These remain as local-only properties for UI purposes
  _uniqueId?: string;
  _originalIndex?: number;
}

export type statusType = "Found" | "Missing" | "Unknown" | undefined;

export interface TitlePresenceAvailability {
  libraryCode: string;
  available: number;
  onLoan: number;
}

export interface TitlePresenceCheckoutHistory {
  location: string;
  count: number;
  charges?: number;
  renewals?: number;
}

export interface TitlePresence {
  availability: TitlePresenceAvailability[];
  checkoutHistory: TitlePresenceCheckoutHistory[];
}

export interface HumeLibraryData {
  item_library_code?: string;
  item_barcode?: string;
  item_call_number?: string;
  item_collection?: string;
  item_type?: string;
  item_status?: string;
  catalog_title?: string;
  catalog_author?: string | null;
  item_category1?: string;
  item_category2?: string;
  item_category3?: string;
  item_category4?: string;
  item_category5?: string;
  item_created_date?: string;
  item_last_activity_date?: string;
  item_legacy_total_charges?: number;
  item_price?: number;
  time_frame?: number; // Duration in days
  average_annual_turnover?: number;
  copy_count?: number;

  // ADD: Missing properties used in HarvestCharts
  item_location?: string;
  home_location?: string;
  total_charges?: number;
  price?: number;
  cost?: number;
  date_created?: string;
  last_activity_date?: string;
}

export interface PublicData {
  Item_isbn?: string;
  ID?: string;
  Edition_Key?: string;
  Work_Key?: string;
  Cover_ID?: string;

  Published_Date?: string;
  Publisher?: string;
  Author?: string;
  Subjects?: string[];
  Description?: string;
  Page_Count?: number;
}

export interface ChartDataset {
  data: number[];
  backgroundColor: string[];
  hoverBackgroundColor: string[];
}

export interface PieChartData {
  labels: string[];
  datasets: ChartDataset[];
}

export interface CategoryItem {
  category: string;
  count: number;
  percentage: number;
  color: string;
}

export interface MonthlyCount {
  month: string; // "YYYY-MM" format, e.g. "2024-07"
  count: number; // Total of charges and renewals
  charges?: number; // Checkouts only; absent on data saved before renewals were split out
  renewals?: number; // Renewals only; absent on data saved before renewals were split out
  location?: string; // Station/branch library name where checkouts occurred
}

/**
 * Wire format of a book's item checkout history. The sync endpoints store it as an opaque JSON blob
 * in the `title_checkout_history` column (legacy name); `kind` lets the client ignore any other blob there.
 */
export interface ItemCheckoutHistoryPayload {
  kind: "item";
  months: MonthlyCount[];
}

export interface StatusDetails {
  count: number;
  totalPrice: number;
  totalCharges: number;
  totalTurnover: number;
  earliestDate?: string | Date; // Allow both string and Date types
  latestDate?: string | Date; // Allow both string and Date types
}

export interface ChartData {
  category: string;
  count: number;
  onLoan: number;
  missing: number; // Changed from optional to required
  notAvailable: number;
  available: number;
  totalCharges?: number;
  earliestDate?: Date;
  latestDate?: Date;
  excludedItems?: number;
  color?: string;
  percentage?: number;
  timeFrame?: number; // Duration in days
  totalPrice?: number; // IMPORTANT: This should preserve price even when totalCharges is 0
  totalTurnover?: number; // Total turnover for the category
  standingOrderCopies?: number; // Endpoint-provided standing-order quantity for top authors
  author?: string | null; // Endpoint-provided author for top titles
  averagePrice?: number; // IMPORTANT: This should preserve average price even when no checkouts
  averageAnnualTurnover?: number;
  averageTurnover?: number; // Average annual turnover from the API
  costPerCheckout?: number; // NEW: Cost per checkout from the API

  // NEW: Detailed breakdown by status with separate financial totals
  availableDetails?: StatusDetails;
  onLoanDetails?: StatusDetails;
  notAvailableDetails?: StatusDetails;
  missingDetails?: StatusDetails;
  // Monthly checkout history for time-series chart
  checkoutsHistoricByMonth?: MonthlyCount[];
  // Top Titles / Top Authors: checkouts within the selected timeframe, lifetime checkouts,
  // and the timeframe (months, or "all") the response was built for
  checkoutsInPeriod?: number;
  checkoutsHistoric?: number;
  // Top Titles / Top Authors: lifetime legacy total charges (the "Total Checkouts" figure)
  legacyTotalCharges?: number;
  checkoutsPeriodMonths?: number | "all";
  // Item barcodes associated with this category/location (for location filtering)
  itemBarcodes?: string[];
}

export interface LibraryLocationGroup {
  homeLibrary: string;
  totalCharges: number;
  bookCount: number;
  locations: ChartData[];
}

// Define a chart section structure
export interface ChartSection {
  itemsByCategory: ChartData[];
  title?: string;
  // Section-level monthly checkout totals (sum across all categories)
  checkoutsHistoricByMonth?: MonthlyCount[];
  // Grouped breakdown by holding/home library for location charts
  libraryGroups?: LibraryLocationGroup[];
}

/*export interface ChartData {
  includedItems: number;
  excludedItems: number;
  itemsByCategory: CategoryItem[];
  pieChartData: PieChartData;
}*/

export interface PieChartData {
  labels: string[];
  datasets: ChartDataset[];
}

export interface CategoryItem {
  category: string;
  count: number;
  percentage: number;
  color: string;
}

export interface TransferParams {
  libraryCode: string;
  collectionCode?: string;
  ageYears?: number;
  minCharges?: number;
  inactiveMonths?: number;
}

export interface CountParams {
  libraryCode?: string;
  collectionCode?: string;
  excludedLibraries?: string | string[];
  excludedLibrary?: string | string[];
}

export interface RangeParams {
  column: "Created_Date" | "Legacy_Total_Charges" | "Last_Activity_Date";
  libraryCode?: string;
  collectionCode?: string;
}

export interface WeedingRangeResponse {
  count: number;
  min_age: number | null;
  max_age: number | null;
  min_age_months?: number | null;
  max_age_months?: number | null;
  min_charges: number | null;
  max_charges: number | null;
  min_inactive_months: number | null;
  max_inactive_months: number | null;
  age_distribution: [number, number][]; // [age, count] pairs
  age_months_distribution?: [number, number][]; // [age_months, count] pairs
  doa_distribution: [number, number][]; // [age, count] pairs
  charges_distribution: [number, number][]; // [charges, count] pairs
  inactivity_distribution: [number, number][]; // [months, count] pairs
  criteria: {
    filterType: WeedType;
    libraryCode?: string;
    collectionCode?: string;
  };
}

export interface ChargesDistributionResponse {
  charges: number[];
  count: number;
  criteria: {
    libraryCode: string;
    collectionCode?: string;
  };
}

export type WeedType = "grubby" | "dead" | "tooold" | "doa";

export interface WeedingDistributionResponse {
  type: WeedType;
  values: number[];
  count: number;
  criteria: {
    weedType: WeedType;
    libraryCode?: string;
    collectionCode?: string;
  };
}

// Add these to your types.ts file
export interface DoaResultsResponse {
  items: Item[];
  count: number;
  criteria: {
    libraryCode?: string;
    collectionCode?: string;
    createdYears: number;
  };
}

export interface DoaStatisticsResponse {
  count: number;
  min_age: number;
  max_age: number;
  ages: number[];
}

// Add to your existing params types if not already there
export interface DoaParams {
  createdYears?: number;
  libraryCode?: string;
  collectionCode?: string;
}

export type AnalyzeScreenParams = {
  editMode?: boolean;
  listId?: string;
  searchParams?: SearchParams;
  listName?: string;
  items?: Item[];
  navId?: number;
  searchLibraryCode?: string | string[]; // Updated to support arrays
  searchCollectionCode?: string;
  author?: string;
  title?: string;
  subject?: string; // NEW: Add subject parameter
};

export type AnalysisTargetsScreenParams = {
  editMode?: boolean;
  listId?: string;
  searchParams?: SearchParams;
  listName?: string;
  items?: Item[];
  navId?: number;
  searchLibraryCode?: string | string[];
  searchCollectionCode?: string;
  author?: string;
  title?: string;
  subject?: string;
};

export type AcquisitionScreenParams = {
  navId?: number;
  searchLibraryCode?: string | string[];
  searchCollectionCode?: string | string[];
  openSettings?: boolean;
};

export type ShelfScreenParams = {
  navId?: number;
};

// Add this interface if it doesn't exist, or update the existing one
export interface WeedingDevParams {
  filterType: "grubby" | "dead" | "tooold" | "doa";
  libraryCode?: string;
  collectionCode?: string | string[];
  threshold?: number;
  maxThreshold?: number; // NEW: Add max threshold parameter
  inactiveMonths?: number;
  yearsOld?: number;
  createdYears?: number; // Note: For DOA filtering, this represents months since creation
  maxCreatedYears?: number; // Note: For DOA filtering, this represents months since creation
  createdMonths?: number; // NEW: Add createdMonths for DOA filtering
  maxCreatedMonths?: number; // NEW: Add maxCreatedMonths for DOA filtering
  author?: string;
  title?: string;
}

export type CultivateScreenParams = {
  editMode?: boolean;
  listId?: string;
  searchParams?: SearchParams;
  listName?: string;
  items?: Item[];
  initialFilterMode?: "weeding" | "find" | "transfer";
  navId?: number;
  searchLibraryCode?: string | string[]; // Updated to support arrays
  searchCollectionCode?: string | string[];
  filterType?: "grubby" | "dead" | "tooold" | "doa";
  threshold?: string;
  maxThreshold?: string;
  inactiveMonths?: string;
  yearsOld?: string;
  createdYears?: string;
  createdMonths?: string; // NEW: Add createdMonths parameter
  maxCreatedMonths?: string; // NEW: Add maxCreatedMonths parameter
  statusType?: FindStatusType | FindStatusType[];
  inactiveWeeks?: string;
  minCharges?: string;
  maxCharges?: string; // NEW: Add maxCharges parameterr
  subject?: string; // NEW: Add subject parameter
};

export type ViewMode = "list" | "gallery" | "charts";

// Chart display types - merged format to avoid conditional controls
export type MergedDisplayMode =
  | "onLoanPercent"
  | "items"
  | "checkouts-total"
  | "checkouts-avg"
  | "price-total"
  | "price-avg"
  | "pricePerCheckout-total"
  | "relativeUse";

export type MergedSizeMode =
  | "onLoanPercent"
  | "items"
  | "checkouts-total"
  | "checkouts-avg"
  | "price-total"
  | "price-avg"
  | "pricePerCheckout-total";

export type MergedAxisMode =
  "items" | "checkouts-total" | "checkouts-avg" | "price-total" | "price-avg";

// Helper functions to parse merged formats
export const parseMergedDisplayMode = (
  merged: MergedDisplayMode,
): {
  displayMode:
    | "items"
    | "checkouts"
    | "price"
    | "onLoanPercent"
    | "pricePerCheckout"
    | "relativeUse";
  valueType: "total" | "average";
} => {
  if (merged === "onLoanPercent")
    return { displayMode: "onLoanPercent", valueType: "total" };
  if (merged === "items") return { displayMode: "items", valueType: "total" };
  if (merged === "checkouts-total")
    return { displayMode: "checkouts", valueType: "total" };
  if (merged === "checkouts-avg")
    return { displayMode: "checkouts", valueType: "average" };
  if (merged === "price-total")
    return { displayMode: "price", valueType: "total" };
  if (merged === "pricePerCheckout-total")
    return { displayMode: "pricePerCheckout", valueType: "total" };
  if (merged === "relativeUse")
    return { displayMode: "relativeUse", valueType: "total" };
  return { displayMode: "price", valueType: "average" };
};

export const createMergedDisplayMode = (
  displayMode:
    | "items"
    | "checkouts"
    | "price"
    | "onLoanPercent"
    | "pricePerCheckout"
    | "relativeUse",
  valueType: "total" | "average",
): MergedDisplayMode => {
  if (displayMode === "onLoanPercent") return "onLoanPercent";
  if (displayMode === "items") return "items";
  if (displayMode === "checkouts")
    return valueType === "total" ? "checkouts-total" : "checkouts-avg";
  if (displayMode === "pricePerCheckout") return "pricePerCheckout-total"; // Only total is valid for pricePerCheckout
  if (displayMode === "relativeUse") return "relativeUse";
  return valueType === "total" ? "price-total" : "price-avg";
};

export const parseMergedSizeMode = (
  merged: MergedSizeMode,
): {
  sizeMode:
    "onLoanPercent" | "items" | "checkouts" | "price" | "pricePerCheckout";
  valueType: "total" | "average";
} => {
  if (merged === "onLoanPercent")
    return { sizeMode: "onLoanPercent", valueType: "total" };
  if (merged === "items") return { sizeMode: "items", valueType: "total" };
  if (merged === "checkouts-total")
    return { sizeMode: "checkouts", valueType: "total" };
  if (merged === "checkouts-avg")
    return { sizeMode: "checkouts", valueType: "average" };
  if (merged === "price-total")
    return { sizeMode: "price", valueType: "total" };
  if (merged === "pricePerCheckout-total")
    return { sizeMode: "pricePerCheckout", valueType: "total" };
  return { sizeMode: "price", valueType: "average" };
};

export const createMergedSizeMode = (
  sizeMode:
    "onLoanPercent" | "items" | "checkouts" | "price" | "pricePerCheckout",
  valueType: "total" | "average",
): MergedSizeMode => {
  if (sizeMode === "onLoanPercent") return "onLoanPercent";
  if (sizeMode === "items") return "items";
  if (sizeMode === "checkouts")
    return valueType === "total" ? "checkouts-total" : "checkouts-avg";
  if (sizeMode === "pricePerCheckout") return "pricePerCheckout-total"; // Only total is valid for pricePerCheckout
  return valueType === "total" ? "price-total" : "price-avg";
};

export const parseMergedAxisMode = (
  merged: MergedAxisMode,
): {
  axisMode: "items" | "checkouts" | "price";
  valueType: "total" | "average";
} => {
  if (merged === "items") return { axisMode: "items", valueType: "total" };
  if (merged === "checkouts-total")
    return { axisMode: "checkouts", valueType: "total" };
  if (merged === "checkouts-avg")
    return { axisMode: "checkouts", valueType: "average" };
  if (merged === "price-total")
    return { axisMode: "price", valueType: "total" };
  return { axisMode: "price", valueType: "average" };
};

export const createMergedAxisMode = (
  axisMode: "items" | "checkouts" | "price",
  valueType: "total" | "average",
): MergedAxisMode => {
  if (axisMode === "items") return "items";
  if (axisMode === "checkouts")
    return valueType === "total" ? "checkouts-total" : "checkouts-avg";
  return valueType === "total" ? "price-total" : "price-avg";
};

// No changes needed - the existing interfaces support the dropdown functionality

export interface SavedCultivation {
  id: string;
  name: string;
  savedAt: string; // ISO datetime

  mode: "weeding" | "find" | "transfer";

  // Library / collection scope (not saved/restored by cultivations — scope is managed independently)
  libraryCode?: string | string[];
  collectionCode?: string | string[];
  bisacCode?: string | string[];

  // Author / title / subject (not saved/restored by cultivations — scope is managed independently)
  author?: string;
  title?: string;
  subject?: string;

  // Weeding params
  filterType?: string;
  threshold?: string;
  maxThreshold?: string;
  inactiveMonths?: string;
  maxWeedingInactiveMonths?: string;
  yearsOld?: string;
  maxYearsOld?: string;
  createdYears?: string;
  maxWeedingCreatedYears?: string;
  weedingCreatedMonths?: string;
  maxWeedingCreatedMonths?: string;
  /**
   * Every weeding filter, in the order added. The fields above describe only the first one;
   * saves made before filters could be combined have just those.
   */
  weedingFilters?: { type: WeedType; min: string; max: string }[];
  /** "any" when items need to match only one of the filters. Absent means all. */
  weedingMatch?: "any";

  // Item statuses (any mode)
  statusType?: FindStatusType | FindStatusType[];

  // Find params (the former Status mode; converted to weeding filters when loaded)
  inactiveWeeks?: string;
  maxInactiveWeeks?: string;

  // Transfer params (the former Transfers mode; converted to weeding filters when loaded)
  minCharges?: string;
  maxCharges?: string;
  createdMonths?: string;
  maxCreatedMonths?: string;
  maxCreatedYears?: string; // kept for backward-compat with old saved cultivations
  maxInactiveMonths?: string;
  transferStatusEnabled?: boolean;

  // editedAt mirrors the server's edited_date and drives last-write-wins conflict resolution.
  // Must be updated on every local mutation (save, delete, edit).
  editedAt?: string; // ISO datetime

  // Soft-delete flag — deleted locally but not yet synced to server
  deleted?: boolean;
}
