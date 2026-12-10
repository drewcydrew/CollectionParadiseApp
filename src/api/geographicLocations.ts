/**
 * Fetches all distinct geographic location values from the library API.
 * Mirrors the fetchBisacCodes pattern.
 *
 * @param serverlessUrl - The serverless URL from settings context
 * @param libraryCode - Optional library code to narrow results
 * @param collectionCode - Optional collection code(s) to narrow results
 * @returns An array of geography strings
 */
import { getLibrariesInGroup } from "../utils/libraryGroupings";

export interface CountOption {
  label: string;
  value: string;
  count?: number;
}

const normalizeLibraryCodes = (libraryCode?: string | string[]): string[] => {
  const rawValues = Array.isArray(libraryCode)
    ? libraryCode
    : libraryCode
      ? [libraryCode]
      : [];

  const expandedValues = rawValues.flatMap((entry) =>
    String(entry ?? "")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean),
  );

  const resolvedValues = expandedValues.flatMap((entry) => {
    if (!entry || entry === "ALL_LIBRARIES") {
      return [];
    }

    if (entry.startsWith("GROUP_")) {
      const groupName = entry.replace(/^GROUP_/, "").replace(/_/g, " ");
      return getLibrariesInGroup(groupName);
    }

    return [entry];
  });

  return [
    ...new Set(
      resolvedValues.filter((value) => value && value !== "ALL_LIBRARIES"),
    ),
  ];
};

const normalizeCountOption = (entry: unknown): CountOption => {
  if (typeof entry === "string") {
    const value = entry.trim();
    return { label: value, value };
  }

  if (Array.isArray(entry) && entry.length >= 2) {
    const [name, count] = entry as [string, number | string];
    const value = String(name ?? "").trim();
    const normalizedCount = Number(count ?? 0);

    return {
      label: `${value} (${Number.isFinite(normalizedCount) ? normalizedCount : 0})`,
      value,
      count: Number.isFinite(normalizedCount) ? normalizedCount : 0,
    };
  }

  if (entry && typeof entry === "object") {
    const maybeValue =
      "value" in entry
        ? entry.value
        : "name" in entry
          ? entry.name
          : "label" in entry
            ? entry.label
            : "location" in entry
              ? entry.location
              : "code" in entry
                ? entry.code
                : "";

    const maybeCount =
      "count" in entry
        ? entry.count
        : "itemCount" in entry
          ? entry.itemCount
          : undefined;

    const value = String(maybeValue ?? "").trim();
    const countNumber = Number(maybeCount ?? 0);

    if (!value) {
      return { label: "", value: "" };
    }

    return {
      label: `${value} (${Number.isFinite(countNumber) ? countNumber : 0})`,
      value,
      count: Number.isFinite(countNumber) ? countNumber : 0,
    };
  }

  return { label: "", value: "" };
};

export const fetchGeographicLocations = async (
  serverlessUrl: string,
  libraryCode?: string | string[],
  collectionCode?: string | string[],
  includeCount = false,
  itemTypeCode?: string | string[],
  collectionGroup?: string | string[],
): Promise<CountOption[]> => {
  let url = `${serverlessUrl}/geographic-locations`;
  const queryParams: string[] = [];
  const normalizedLibraryCodes = normalizeLibraryCodes(libraryCode);

  if (normalizedLibraryCodes.length > 0) {
    queryParams.push(
      `libraryCode=${encodeURIComponent(normalizedLibraryCodes.join(","))}`,
    );
  }

  if (collectionCode) {
    if (Array.isArray(collectionCode)) {
      const valid = collectionCode.filter((c) => c !== "ALL" && c !== "");
      if (valid.length > 0) {
        queryParams.push(`collection=${encodeURIComponent(valid.join(","))}`);
      }
    } else if (collectionCode !== "ALL") {
      queryParams.push(`collection=${encodeURIComponent(collectionCode)}`);
    }
  }

  if (collectionGroup) {
    const validGroups = (Array.isArray(collectionGroup) ? collectionGroup : [collectionGroup])
      .map((value) => String(value ?? "").trim())
      .filter((value) => value.length > 0);
    if (validGroups.length > 0) {
      queryParams.push(`collectionGroup=${encodeURIComponent(validGroups.join(","))}`);
    }
  }

  if (itemTypeCode) {
    const validItemTypes = (Array.isArray(itemTypeCode) ? itemTypeCode : [itemTypeCode])
      .map((value) => String(value ?? "").trim())
      .filter((value) => value.length > 0 && value !== "ALL_ITEM_TYPES");

    if (validItemTypes.length > 0) {
      const paramName = validItemTypes.length === 1 ? "itemType" : "itemTypes";
      queryParams.push(
        `${paramName}=${encodeURIComponent(validItemTypes.join(","))}`,
      );
    }
  }

  if (includeCount) {
    queryParams.push("includeCount=true");
  }

  if (queryParams.length > 0) {
    url += `?${queryParams.join("&")}`;
  }

  console.log("[GeoLocations] Fetching geographic locations with URL:", url);

  const response = await fetch(url);

  if (!response.ok) {
    if (response.status === 500) {
      const errorData = await response.json();
      throw new Error(
        errorData.error || "Server error while fetching geographic locations",
      );
    } else {
      throw new Error(`HTTP error! Status: ${response.status}`);
    }
  }

  const data = await response.json();

  if (data && data.error) {
    throw new Error(data.error);
  }

  if (!Array.isArray(data)) {
    return [];
  }

  return data.map(normalizeCountOption).filter((option) => option.value.length > 0);
};
