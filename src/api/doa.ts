import { 
    Item, 
    PruneParams, 
    WeedParams, 
    WeedingDevParams, 
    WeedingRangeResponse, 
    WeedType, 
    WeedingDistributionResponse,
    TransferParams,
    DoaParams,
    DoaResultsResponse,
    DoaStatisticsResponse,
  } from '../types/types';
  import { API_BASE_URL, mapItemFields, handleApiError } from './utils';
  

  

/**
 * Fetches items matching DOA (Dead on Arrival) criteria - items with zero charges
 * @param {DoaParams} params - Parameters for filtering DOA items
 * @returns {Promise<DoaResultsResponse>} A promise that resolves to DOA items and metadata
 * @throws Will throw an error if the request fails
 */
export const fetchDoaResults = async (params: DoaParams = {}): Promise<DoaResultsResponse> => {
    // Build the API request URL with query parameters
    let url = `${API_BASE_URL}/doa/results`;
    
    const queryParams = [];
    
    // Add optional parameters if provided
    if (params.libraryCode) {
      queryParams.push(`libraryCode=${encodeURIComponent(params.libraryCode)}`);
    }
    
    if (params.collectionCode) {
      queryParams.push(`collectionCode=${encodeURIComponent(params.collectionCode)}`);
    }
    
    if (params.createdYears !== undefined) {
      queryParams.push(`createdYears=${params.createdYears}`);
    }
    
    // Append query parameters if any exist
    if (queryParams.length > 0) {
      url += `?${queryParams.join('&')}`;
    }
  
    // Make the API request
    const response = await fetch(url);
    
    if (!response.ok) {
      // Handle error responses based on status code
      if (response.status === 400) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Invalid parameters provided');
      } else if (response.status === 404) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'No DOA items found for the specified criteria');
      } else {
        throw new Error(`HTTP error! Status: ${response.status}`);
      }
    }
    
    const data = await response.json();
    
    // If the API returns an error object, throw it
    if (data && data.error) {
      throw new Error(data.error);
    }
    
    // Transform the returned items if needed
    if (data.items) {
      data.items = data.items.map(mapItemFields);
    }
    
    return data;
  };
  
  /**
   * Fetches age statistics for DOA (Dead on Arrival) items - items with zero charges
   * @param {string} [libraryCode] - Optional library code to filter by
   * @param {string} [collectionCode] - Optional collection code to further filter the results
   * @returns {Promise<DoaStatisticsResponse>} A promise that resolves to DOA age statistics
   * @throws Will throw an error if the request fails
   */
  export const fetchDoaStatistics = async (
    libraryCode?: string,
    collectionCode?: string
  ): Promise<DoaStatisticsResponse> => {
    // Build the API request URL with query parameters
    let url = `${API_BASE_URL}/doa/statistics`;
    
    const queryParams = [];
    
    // Add optional parameters if provided
    if (libraryCode) {
      queryParams.push(`libraryCode=${encodeURIComponent(libraryCode)}`);
    }
    
    if (collectionCode) {
      queryParams.push(`collectionCode=${encodeURIComponent(collectionCode)}`);
    }
    
    // Append query parameters if any exist
    if (queryParams.length > 0) {
      url += `?${queryParams.join('&')}`;
    }
  
    // Make the API request
    const response = await fetch(url);
    
    if (!response.ok) {
      // Handle error responses based on status code
      if (response.status === 400) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Invalid parameters provided');
      } else if (response.status === 404) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'No DOA items found for the specified criteria');
      } else {
        throw new Error(`HTTP error! Status: ${response.status}`);
      }
    }
    
    const data = await response.json();
    
    // If the API returns an error object, throw it
    if (data && data.error) {
      throw new Error(data.error);
    }
    
    return data;
  };
  
  