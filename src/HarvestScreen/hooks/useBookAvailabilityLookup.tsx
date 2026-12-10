import { useState, useEffect } from "react";
import { useSettings } from "../../context/EndpointSettings";
import { TitlePresenceAvailability } from "../../types/types";

export interface LibraryAvailability {
  libraryCode: string;
  totalQuantity: number;
  collections: {
    collection: string;
    totalQuantity: number;
    statusBreakdown: Record<string, number>;
  }[];
  statusBreakdown: {
    available: number;
    onLoan: number;
    missing: number;
    lostAssumed: number;
    other: number;
  };
}

export interface BookAvailabilityResult {
  success: boolean;
  searchCriteria: {
    author?: string;
    title?: string;
    collection?: string;
  };
  matchingTitles: string[];
  matchingAuthors: string[];
  totalQuantity: number;
  totalLibraries: number;
  libraries: LibraryAvailability[];
  lookupTime: string;
}

// Fixed palette of visually distinct colors (expand as needed)
const LIBRARY_COLORS = [
  "#0071bb",
  "#c62828",
  "#8e24aa",
  "#43a047",
  "#fbc02d",
  "#e65100",
  "#00897b",
  "#6d4c41",
  "#3949ab",
  "#00acc1",
  "#7cb342",
  "#f57c00",
  "#5e35b1",
  "#c0ca33",
  "#039be5",
  "#ffb300",
  "#388e3c",
  "#ad1457",
  "#afb42b",
  "#ff7043",
  "#0288d1",
  "#689f38",
  "#ffa000",
  "#512da8",
  "#fdd835",
  "#1976d2",
  "#009688",
  "#d4e157",
  "#ab47bc",
  "#ffca28",
  "#455a64",
  "#e57373",
  "#64b5f6",
  "#ffd54f",
  "#81c784",
  "#ba68c8",
  "#a1887f",
];

// Deterministic color assignment based on hash of library code
export function getLibraryColor(libraryCode: string) {
  // Simple hash function (djb2)
  let hash = 5381;
  for (let i = 0; i < libraryCode.length; i++) {
    hash = (hash << 5) + hash + libraryCode.charCodeAt(i);
  }
  const idx = Math.abs(hash) % LIBRARY_COLORS.length;
  return LIBRARY_COLORS[idx];
}

/** Library codes currently holding at least one copy of the title. */
export function getHeldLibraryCodes(
  libraries: LibraryAvailability[] | undefined,
): string[] {
  if (!libraries) return [];
  return libraries
    .filter((lib) => lib.totalQuantity > 0)
    .map((lib) => lib.libraryCode);
}

/** Library codes where saved title-presence data reports at least one copy. */
export function getTitlePresenceLibraryCodes(
  availability: TitlePresenceAvailability[] | undefined,
): string[] {
  if (!availability) return [];
  return availability
    .filter((library) => library.available + library.onLoan > 0)
    .map((library) => library.libraryCode);
}

export { getTitlePresenceIsOnlyCopy } from "../../utils/bookExportFields";

export function useBookAvailabilityLookup(
  author?: string,
  title?: string,
  collection?: string,
) {
  const { serverlessUrl } = useSettings();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<BookAvailabilityResult | null>(null);

  useEffect(() => {
    if (!author && !title && !collection) {
      setResult(null);
      setError(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    const params = new URLSearchParams();
    if (author) params.append("author", author);
    if (title) params.append("title", title);
    if (collection) params.append("collection", collection);

    const endpoint = `${serverlessUrl}/availabilityLookup?${params.toString()}`;

    console.log("Fetching availability from:", endpoint);

    fetch(endpoint)
      .then(async (response) => {
        if (!response.ok) {
          const data = await response.json();
          throw new Error(data.error || "Failed to fetch availability");
        }
        return response.json();
      })
      .then((data) => {
        setResult(data);
        setError(null);
      })
      .catch((err) => {
        setError(err.message || "Unknown error");
        setResult(null);
      })
      .finally(() => setLoading(false));
  }, [author, title, collection, serverlessUrl]);

  return { loading, error, result };
}
