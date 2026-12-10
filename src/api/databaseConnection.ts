import { 
  Item, 
  PruneParams, 
  WeedParams, 
  WeedingDevParams,
  TransferParams,
  CountParams,
  RangeParams,
  WeedingRangeResponse,
  ChargesDistributionResponse,
  WeedType,
  WeedingDistributionResponse,
  DoaParams,
  DoaResultsResponse,
  DoaStatisticsResponse,
} from '../types/types';

/**
 * API service for handling all data fetching operations
 */

/**
 * Maps the new API response structure to maintain backward compatibility
 * @param {any} item - Raw item data from API
 * @returns {Item} - Formatted item with both new and legacy fields
 */



const mapItemFields = (item: any): Item => {
  return {
    // Original new fields
    "Item_Library_Code": item["Item_Library_Code"],
    "Item_Barcode": item["Item_Barcode"],
    "Item_Call_Number": item["Item_Call_Number"],
    "Item_Collection": item["Item_Collection"],
    "Item_Type": item["Item_Type"],
    "Item_Status": item["Item_Status"],
    "Catalog_Title": item["Catalog_Title"],
    "Catalog_Author": item["Catalog_Author"],
    "Item_Category1": item["Item_Category1"],
    "Item_Category2": item["Item_Category2"],
    "Item_Category3": item["Item_Category3"],
    "Item_Category4": item["Item_Category4"],
    "Item_Category5": item["Item_Category5"],
    "Item_Created_Date": item["Item_Created_Date"],  // Fixed: removed " Date" suffix
    "Item_Last_Activity_Date": item["Item_Last_Activity_Date"],
    "Item_Legacy_Total_Charges": item["Item_Legacy_Total_Charges"],
    "notes": item["notes"],
    "Status": item["Status"],
  };
};


interface CreatedDateRange {
  min_age: number;
  max_age: number;
  criteria: {
    libraryCode?: string;
    collectionCode?: string;
    column: string;
  };
}

interface LastActivityDateRange {
  min_months_inactive: number;
  max_months_inactive: number;
  current_date: string;
  criteria: {
    libraryCode?: string;
    collectionCode?: string;
    column: string;
  };
}

interface NumericRange {
  min_value: number;
  max_value: number;
  criteria: {
    libraryCode?: string;
    collectionCode?: string;
    column: string;
  };
}

type RangeResponse = CreatedDateRange | LastActivityDateRange | NumericRange;

