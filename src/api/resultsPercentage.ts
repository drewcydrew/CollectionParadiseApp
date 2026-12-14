import { expandCollectionCodes } from "../utils/collectionGroupings";
export interface CollectionPercentage {
  collectionCode: string;
  matchingItems: number;
  turnoverEligibleItems?: number;
  matchingItemsIncludingLost?: number;
  totalItems: number;
  percentage: number;
  totalCheckouts?: number;
  totalCheckoutsTurnoverEligible?: number;
  totalDays?: number;
  averageAnnualCheckouts?: number;
  acquiredLastYear?: number;
  acquiredLast5Years?: number;
  onLoan?: number;
  onShelf?: number;
  goneMissing?: number;
  capacity?: number | null;
  averageWidth?: number | null;
}

export interface LibraryPercentage {
  libraryCode: string;
  matchingItems: number;
  turnoverEligibleItems?: number;
  matchingItemsIncludingLost?: number;
  totalItems: number;
  percentage: number;
  totalCheckouts?: number;
  totalCheckoutsTurnoverEligible?: number;
  totalDays?: number;
  averageAnnualCheckouts?: number;
  acquiredLastYear?: number;
  acquiredLast5Years?: number;
  onLoan?: number;
  onShelf?: number;
  goneMissing?: number;
  collections: CollectionPercentage[];
}

export interface ResultsPercentageResponse {
  totalMatchingItems: number;
  totalItemsInScope: number;
  totalTurnoverEligibleItems?: number;
  matchingItemsIncludingLost?: number;
  overallPercentage: number;
  totalCheckouts?: number;
  totalCheckoutsTurnoverEligible?: number;
  totalDays?: number;
  overallAverageAnnualCheckouts?: number;
  totalAcquiredLastYear?: number;
  totalAcquiredLast5Years?: number;
  totalOnLoan?: number;
  totalOnShelf?: number;
  totalGoneMissing?: number;
  byLibrary: LibraryPercentage[];
  criteria: {
    appliedFilters: { type: string; [key: string]: any }[];
    libraryCode: string | null;
    collectionCode: string | null;
    status: string | null;
    author: string | null;
    title: string | null;
    subject: string | null;
    bisac: string | null;
    geography: string | null;
    doa: boolean | null;
    turnoverExclusionDays?: number | null;
    params: {
      minCharges: number | null;
      maxCharges: number | null;
      inactiveMonths: number | null;
      maxInactiveMonths: number | null;
      createdYears: number | null;
      maxCreatedYears: number | null;
      createdMonths: number | null;
      maxCreatedMonths: number | null;
    };
  };
}

export interface ResultsPercentageParams {
  libraryCode?: string;
  collectionCode?: string;
  bisac?: string;
  geography?: string;
  author?: string;
  title?: string;
  subject?: string;
  status?: string;
  minCharges?: number;
  maxCharges?: number;
  inactiveMonths?: number;
  maxInactiveMonths?: number;
  createdMonths?: number;
  maxCreatedMonths?: number;
  doa?: boolean;
}

export const fetchResultsPercentage = async (
  serverlessUrl: string,
  params: ResultsPercentageParams = {},
): Promise<ResultsPercentageResponse> => {
  const {
    libraryCode,
    collectionCode,
    bisac,
    geography,
    author,
    title,
    subject,
    status,
    minCharges,
    maxCharges,
    inactiveMonths,
    maxInactiveMonths,
    createdMonths,
    maxCreatedMonths,
    doa,
  } = params;

  let url = `${serverlessUrl}/results-percentage?`;

  if (libraryCode) {
    url += `libraryCode=${encodeURIComponent(libraryCode)}&`;
  }
  const collectionCodes = await expandCollectionCodes(serverlessUrl, collectionCode);
  if (collectionCodes) {
    url += `collectionCode=${encodeURIComponent(collectionCodes)}&`;
  }
  if (bisac) {
    url += `bisac=${encodeURIComponent(bisac)}&`;
  }
  if (geography) {
    url += `geography=${encodeURIComponent(geography)}&`;
  }
  if (author && author.trim()) {
    url += `author=${encodeURIComponent(author.trim())}&`;
  }
  if (title && title.trim()) {
    url += `title=${encodeURIComponent(title.trim())}&`;
  }
  if (subject && subject.trim()) {
    url += `subject=${encodeURIComponent(subject.trim())}&`;
  }
  if (status) {
    url += `status=${encodeURIComponent(status)}&`;
  }
  if (minCharges !== undefined && minCharges !== null) {
    url += `minCharges=${minCharges}&`;
  }
  if (maxCharges !== undefined && maxCharges !== null) {
    url += `maxCharges=${maxCharges}&`;
  }
  if (inactiveMonths !== undefined && inactiveMonths !== null) {
    url += `inactiveMonths=${inactiveMonths}&`;
  }
  if (maxInactiveMonths !== undefined && maxInactiveMonths !== null) {
    url += `maxInactiveMonths=${maxInactiveMonths}&`;
  }
  if (createdMonths !== undefined && createdMonths !== null) {
    url += `createdMonths=${createdMonths}&`;
  }
  if (maxCreatedMonths !== undefined && maxCreatedMonths !== null) {
    url += `maxCreatedMonths=${maxCreatedMonths}&`;
  }
  if (doa) {
    url += `doa=true&`;
  }

  console.log("Fetching results percentage with URL:", url);

  const response = await fetch(url);
  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(
      `HTTP ${response.status}: ${errorText || response.statusText}`,
    );
  }

  return response.json() as Promise<ResultsPercentageResponse>;
};

export default fetchResultsPercentage;
