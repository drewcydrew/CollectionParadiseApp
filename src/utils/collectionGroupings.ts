/**
 * Collection grouping mappings for organizing library collections into broader categories
 * Now supports collections being assigned to multiple groups
 */

export const COLLECTION_GROUPS: Record<string, string[]> = {
  // All Adult Fiction
  'A-FICTION': ['All Adult Fiction Collections'],
  'Adult Fiction': ['All Adult Fiction Collections'],
  'Action & Adventure': ['All Adult Fiction Collections'],
  'Crime & Thriller': ['All Adult Fiction Collections'],
  'Historical Fiction': ['All Adult Fiction Collections'],
  'Horror': ['All Adult Fiction Collections'],
  'Literature & Classics': ['All Adult Fiction Collections'],
  'Romance Fiction': ['All Adult Fiction Collections'],
  'Science Fiction & Fantasy': ['All Adult Fiction Collections'],
  'CRIM-MYST': ['All Adult Fiction Collections'],
  'ROMANCE': ['All Adult Fiction Collections'],
  'SCIFI-FAN': ['All Adult Fiction Collections'],
  'HISTORICAL': ['All Adult Fiction Collections'],
  'ACTION': ['All Adult Fiction Collections'],
  'LIT-CLASS': ['All Adult Fiction Collections'],
  'HORROR': ['All Adult Fiction Collections'],
  'FICTION': ['All Adult Fiction Collections'],
  'GRAPHIC': ['All Adult Fiction Collections'],
  'LP-FICTION': ['All Adult Fiction Collections'],
  'STRY-COLNH': ['All Adult Fiction Collections'],
  'REDHOT-RD': ['All Adult Fiction Collections'],

  // All Adult Non-Fiction Collections
  'Arts & Craft': ['All Adult Non-Fiction Collections'],
  'Biographies': ['All Adult Non-Fiction Collections'],
  'Business': ['All Adult Non-Fiction Collections'],
  'Society & Culture': ['All Adult Non-Fiction Collections'],
  'Cooking': ['All Adult Non-Fiction Collections'],
  'Health & Wellness': ['All Adult Non-Fiction Collections'],
  'History': ['All Adult Non-Fiction Collections'],
  'Home & Garden': ['All Adult Non-Fiction Collections'],
  'Writing & Essays': ['All Adult Non-Fiction Collections'],
  'Parenting': ['All Adult Non-Fiction Collections'],
  'Science & Technology': ['All Adult Non-Fiction Collections'],
  'Travel': ['All Adult Non-Fiction Collections'],
  'TRAVEL': ['All Adult Non-Fiction Collections'],
  'True Crime': ['All Adult Non-Fiction Collections'],
  'BIOGRAPHY': ['All Adult Non-Fiction Collections'],
  'HEALTH': ['All Adult Non-Fiction Collections'],
  'NONFICTION': ['All Adult Non-Fiction Collections'],
  'FOOD-COOK': ['All Adult Non-Fiction Collections'],
  'CULT-SOC': ['All Adult Non-Fiction Collections'],
  'ARTS-MAKE': ['All Adult Non-Fiction Collections'],
  'SCI-TECH': ['All Adult Non-Fiction Collections'],
  'TRAV-LEIS': ['All Adult Non-Fiction Collections'],
  'HOUSEGARDN': ['All Adult Non-Fiction Collections'],
  'BUS-EMPLOY': ['All Adult Non-Fiction Collections'],
  'PARENT-EDU': ['All Adult Non-Fiction Collections'],
  'REFERENCE': ['All Adult Non-Fiction Collections'],
  'NF-LIT-CL': ['All Adult Non-Fiction Collections'],
  'TRUECRIME': ['All Adult Non-Fiction Collections'],
  'HISTORY': ['All Adult Non-Fiction Collections'],
  'SOC-POL': ['All Adult Non-Fiction Collections'],
  'TECHNOLOGY': ['All Adult Non-Fiction Collections'],
  'SCIENCE-NF': ['All Adult Non-Fiction Collections'],
  'FOODWINE': ['All Adult Non-Fiction Collections'],
  'ARTS': ['All Adult Non-Fiction Collections'],
  'HIST-WORLD': ['All Adult Non-Fiction Collections'],
  'PARENT': ['All Adult Non-Fiction Collections'],
  'LP-NONFIC': ['All Adult Non-Fiction Collections'],

  // All Junior Collections
  'Boardbook': ['All Junior Collections'],
  'Junior DVD': ['All Junior Collections'],
  'Early Readers': ['All Junior Collections'],
  'Junior Fiction': ['All Junior Collections'],
  'Junior Graphic': ['All Junior Collections'],
  'Junior Non-Fiction': ['All Junior Collections'],
  'Picture books': ['All Junior Collections'],
  'J-PICBK': ['All Junior Collections'],
  'J-FICTION': ['All Junior Collections'],
  'J-EASY': ['All Junior Collections'],
  'J-NONFIC': ['All Junior Collections'],
  'BOARDBK-NH': ['All Junior Collections'],
  'J-GRAPHIC': ['All Junior Collections'],
  'J-DVD': ['All Junior Collections'],
  'J-LOTE': ['All Junior Collections'],
  'J-AUDIO-BK': ['All Junior Collections'],
  'BOARD-BOOK': ['All Junior Collections'],
  'PIC-BOOK': ['All Junior Collections'],
  'J-ANIMALS': ['All Junior Collections'],
  'J-FUNFACTS': ['All Junior Collections'],
  'J-CD-MUSIC': ['All Junior Collections'],
  'J-MAGAZINE': ['All Junior Collections'],
  'J-KIT': ['All Junior Collections'],
  'J-SCIENCE': ['All Junior Collections'],
  'J-PEOPLE': ['All Junior Collections'],
  'J-CREATE': ['All Junior Collections'],
  'J-TALES': ['All Junior Collections'],

  // All Language Collections
  'TURKISH': ['All Language Collections'],
  'ESL': ['All Language Collections'],
  'SINHALESE': ['All Language Collections'],
  'PANJABI': ['All Language Collections'],
  'HINDI': ['All Language Collections'],
  'ARABIC': ['All Language Collections'],
  'TAMIL': ['All Language Collections'],
  'ITALIAN': ['All Language Collections'],
  'CHINESE': ['All Language Collections'],
  'URDU': ['All Language Collections'],
  'GREEK': ['All Language Collections'],
  'VIETNAMESE': ['All Language Collections'],
  'ITA-FIC': ['All Language Collections'],
  'ITA-NFIC': ['All Language Collections'],
  'ITA-CD': ['All Language Collections'],
  'ITA-MAG': ['All Language Collections'],
  'ITA-DVD': ['All Language Collections'],
  'SPA-NONFIC': ['All Language Collections'],
  'SPA-FIC': ['All Language Collections'],
  'SPA-DVD': ['All Language Collections'],
  'CHI-NONFIC': ['All Language Collections'],
  'CHI-FIC': ['All Language Collections'],
  'CHI-CD': ['All Language Collections'],
  'CHI-MAG': ['All Language Collections'],
  'CHI-DVD': ['All Language Collections'],
  'GRE-NFIC': ['All Language Collections'],
  'GRE-FIC': ['All Language Collections'],
  'GRE-CD': ['All Language Collections'],
  'GRE-MAG': ['All Language Collections'],
  'GRE-DVD': ['All Language Collections'],
  'GRE-JPIC': ['All Language Collections'],
  'VIE-NFIC': ['All Language Collections'],
  'VIE-FIC': ['All Language Collections'],
  'VIE-CD': ['All Language Collections'],
  'VIE-MAG': ['All Language Collections'],
  'VIE-DVD': ['All Language Collections'],

  // All Teen Collections
  'T-FICTION': ['All Teen Collections'],
  'T-GRAPHIC': ['All Teen Collections'],
  'VCE': ['All Teen Collections'],
  'YA-FICTION': ['All Teen Collections'],
  'YA-NONFIC': ['All Teen Collections'],
  'YA-AUDIOBK': ['All Teen Collections'],
  'YA-GRAPHIC': ['All Teen Collections'],

  'DVD': ['Other'],
  'LARGEPRINT': ['Other'],
  'AUDIO-BOOK': ['Other'],
  'MAGAZINE': ['Other'],
  'AD-GRAPHIC': ['Other'],
  'CD-MUSIC': ['Other'],
  'VINYLREC': ['Other'],
  'HOMEGARDN': ['Other'],
  'INTRANSIT': ['Other'],
  'LIBOFTHING': ['Other'],
  'WORKROOM': ['Other'],
  'LOCALHIST': ['Other'],

  // undefined / legacy entries
  //'PIC-BOOK': ['Other'],
  //'HOMEGARDN': ['Other'],
  //'INTRANSIT': ['Other'],
};

/**
 * Get the collection groups for a given collection code
 * @param collection The collection code to map
 * @returns Array of collection group names, or array with original collection if not found
 */
export const getCollectionGroups = (collection: string): string[] => {
  return COLLECTION_GROUPS[collection] || [collection];
};

/**
 * Get the first collection group for a given collection code (for backward compatibility)
 * @param collection The collection code to map
 * @returns The first collection group name, or the original collection if not found
 */
export const getCollectionGroup = (collection: string): string => {
  const groups = COLLECTION_GROUPS[collection];
  return groups ? groups[0] : collection;
};

/**
 * Get all unique collection group names
 * @returns Array of all collection group names
 */
export const getAllCollectionGroups = (): string[] => {
  const allGroups = Object.values(COLLECTION_GROUPS).flat();
  return [...new Set(allGroups)];
};

/**
 * Get all collections that belong to a specific group
 * @param groupName The collection group name
 * @returns Array of collection codes in that group
 */
export const getCollectionsInGroup = (groupName: string): string[] => {
  const collections = Object.entries(COLLECTION_GROUPS)
    .filter(([, groups]) => 
      groups.some(group => group.toLowerCase() === groupName.toLowerCase())
    )
    .map(([collection]) => collection);
    
  return collections;
};

/**
 * Sum the counts for every collection in a group.
 * Used to populate the display count for virtual GROUP_* values in the dropdown.
 */
export const getCollectionGroupCount = (
  groupName: string,
  collectionCounts:
    | Record<string, number | undefined>
    | Map<string, number | undefined>
    | Array<{ value: string; count?: number }>,
): number => {
  const memberCollections = getCollectionsInGroup(groupName);
  if (memberCollections.length === 0) {
    return 0;
  }

  const countMap =
    collectionCounts instanceof Map
      ? collectionCounts
      : Array.isArray(collectionCounts)
        ? new Map(
            collectionCounts.map((entry) => [
              entry.value,
              Number.isFinite(Number(entry.count)) ? Number(entry.count) : 0,
            ]),
          )
        : new Map(
            Object.entries(collectionCounts).map(([key, value]) => [
              key,
              Number.isFinite(Number(value)) ? Number(value) : 0,
            ]),
          );

  return memberCollections.reduce((total, collectionCode) => {
    const memberCount = Number(countMap.get(collectionCode) ?? 0);
    return total + (Number.isFinite(memberCount) ? memberCount : 0);
  }, 0);
};

/**
 * Check if a collection belongs to a specific group
 * @param collection The collection code
 * @param groupName The group name to check
 * @returns True if the collection belongs to the group
 */
export const isCollectionInGroup = (collection: string, groupName: string): boolean => {
  const groups = COLLECTION_GROUPS[collection];
  return groups ? groups.some(group => group.toLowerCase() === groupName.toLowerCase()) : false;
};

/**
 * Get a flat mapping of collection to group for backward compatibility
 * This returns the first group for each collection
 * @returns Record mapping collection codes to their primary group
 */
export const getCollectionGroupMapping = (): Record<string, string> => {
  const mapping: Record<string, string> = {};
  Object.entries(COLLECTION_GROUPS).forEach(([collection, groups]) => {
    mapping[collection] = groups[0];
  });
  return mapping;
};