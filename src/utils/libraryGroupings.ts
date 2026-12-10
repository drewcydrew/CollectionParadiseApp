/**
 * Library grouping mappings for organizing libraries into broader categories.
 * Maps group display names to the array of actual library codes they contain.
 *
 * Usage: when a user selects a group (e.g. "All Digital Collections") in the
 * library picker, the GROUP_ prefixed value is expanded back into the individual
 * library codes before the query is sent to the API.
 *
 * The physical-library group is kept in the same virtual-group format so the
 * selector and the existing GROUP_ expansion logic can treat it exactly like the
 * digital-library grouping.
 */

export const LIBRARY_GROUPS: Record<string, string[]> = {
  'All Digital Collections': ['BorrowBox', 'Cloud Library'],
  'All Physical Collections': [
    'Jasmine Library',
    'Rose Library',
    'Tulip Library',
    'Broadmeadows Library',
    'Craigieburn Library',
    'Gladstone Park Community Library',
    'Sunbury Library',
    'Tullamarine Library',
  ],
};

/**
 * Get the library codes belonging to a specific group.
 * @param groupName The display name of the group
 * @returns Array of library codes in that group, or empty array if not found
 */
export const getLibrariesInGroup = (groupName: string): string[] => {
  // Case-insensitive lookup
  const entry = Object.entries(LIBRARY_GROUPS).find(
    ([key]) => key.toLowerCase() === groupName.toLowerCase(),
  );
  return entry ? entry[1] : [];
};

/**
 * Get all unique library group names.
 * @returns Array of all group display names
 */
export const getAllLibraryGroups = (): string[] => {
  return Object.keys(LIBRARY_GROUPS);
};

/**
 * Check if a library code is a virtual group value (GROUP_ prefixed).
 * @param value The library value to check
 * @returns True if the value represents a group
 */
export const isLibraryGroupValue = (value: string): boolean => {
  return value.startsWith('GROUP_');
};

/**
 * Convert a GROUP_ prefixed picker value back to the display group name.
 * e.g. "GROUP_All_Digital_Collections" → "All Digital Collections"
 */
export const groupValueToName = (groupValue: string): string => {
  return groupValue.replace('GROUP_', '').replace(/_/g, ' ');
};

/**
 * Convert a group display name to the GROUP_ prefixed picker value.
 * e.g. "All Digital Collections" → "GROUP_All_Digital_Collections"
 */
export const groupNameToValue = (groupName: string): string => {
  return 'GROUP_' + groupName.replace(/ /g, '_');
};
