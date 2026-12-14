/**
 * Collection groups, such as "All Adult Fiction Collections".
 *
 * Which collections belong to each group is set in the Data Portal and served by
 * /collection-groupings. Nothing is defined here: a picked group travels through the
 * app as a GROUP_ value, and the API functions expand it just before the request.
 */

/** Group name -> the collection codes in it. */
export type CollectionGroups = Record<string, string[]>;

const GROUP_PREFIX = "GROUP_";
/** The server caches its groups for 5 minutes, so asking more often gains nothing. */
const MAX_AGE_MS = 5 * 60 * 1000;

const keyOf = (value: string): string => value.trim().toLowerCase();

const loaded = new Map<string, { groups: CollectionGroups; loadedAt: number }>();
const loading = new Map<string, Promise<CollectionGroups>>();

const getJson = async (url: string): Promise<any> => {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Could not load the collection groups (HTTP ${response.status}).`);
  }
  return response.json();
};

/**
 * Combines the Data Portal's groups with the codes items actually have. Names are matched
 * ignoring case (a group may say "Horror" where items say "HORROR"), because some
 * endpoints compare codes exactly. Names no item uses are kept as they are.
 */
export const buildCollectionGroups = (
  names: string[],
  rows: { collection_group: string; collection_name: string }[],
  collectionCodes: (string | null)[],
): CollectionGroups => {
  const codesByKey = new Map<string, string[]>();
  collectionCodes.forEach((code) => {
    if (!code?.trim()) return;
    codesByKey.set(keyOf(code), [...(codesByKey.get(keyOf(code)) ?? []), code]);
  });

  const groups: CollectionGroups = Object.fromEntries(
    names.map((name) => [name, [] as string[]]),
  );
  rows.forEach(({ collection_group: group, collection_name: name }) => {
    if (!group?.trim() || !name?.trim()) return;
    const codes = codesByKey.get(keyOf(name)) ?? [name.trim()];
    groups[group] = [...new Set([...(groups[group] ?? []), ...codes])];
  });
  return groups;
};

/** Loads the groups for a server. Keeps the last good copy if a later refresh fails. */
export const loadCollectionGroups = (serverlessUrl: string): Promise<CollectionGroups> => {
  const cached = loaded.get(serverlessUrl);
  if (cached && Date.now() - cached.loadedAt < MAX_AGE_MS) {
    return Promise.resolve(cached.groups);
  }
  const pending = loading.get(serverlessUrl);
  if (pending) return pending;

  const request = (async () => {
    try {
      const [groupings, codes] = await Promise.all([
        getJson(`${serverlessUrl}/collection-groupings`),
        getJson(`${serverlessUrl}/collection-codes`),
      ]);
      if (!Array.isArray(groupings?.rows) || !Array.isArray(codes)) {
        throw new Error("Could not load the collection groups.");
      }
      const groups = buildCollectionGroups(groupings.groups ?? [], groupings.rows, codes);
      loaded.set(serverlessUrl, { groups, loadedAt: Date.now() });
      return groups;
    } catch (error) {
      if (cached) return cached.groups;
      throw error;
    } finally {
      loading.delete(serverlessUrl);
    }
  })();
  loading.set(serverlessUrl, request);
  return request;
};

export const isCollectionGroupValue = (code: string): boolean => code.startsWith(GROUP_PREFIX);

/** "GROUP_All_Teen_Collections" -> "All Teen Collections" */
export const decodeCollectionGroup = (code: string): string =>
  code.slice(GROUP_PREFIX.length).replace(/_/g, " ");

/** The collections in a group, or an empty list if it has none or doesn't exist. */
export const getCollectionsInGroup = (groups: CollectionGroups, groupName: string): string[] =>
  Object.entries(groups).find(([name]) => keyOf(name) === keyOf(groupName))?.[1] ?? [];

/**
 * Turns a collection selection into comma-separated codes for a request, expanding any
 * groups. Returns undefined only when nothing was selected: a group with no collections
 * stays as its GROUP_ value, which matches no items, rather than widening the search
 * to everything.
 */
export const expandCollectionCodes = async (
  serverlessUrl: string,
  selection: string | string[] | undefined,
): Promise<string | undefined> => {
  const codes = (Array.isArray(selection) ? selection : [selection ?? ""])
    .flatMap((value) => value.split(","))
    .map((code) => code.trim())
    .filter((code) => code && code !== "ALL" && code !== "ALL_COLLECTIONS");
  if (!codes.length) return undefined;
  if (!codes.some(isCollectionGroupValue)) return codes.join(",");

  const groups = await loadCollectionGroups(serverlessUrl);
  const expanded = codes.flatMap((code) => {
    if (!isCollectionGroupValue(code)) return [code];
    const members = getCollectionsInGroup(groups, decodeCollectionGroup(code));
    return members.length ? members : [code];
  });
  return [...new Set(expanded)].join(",");
};

/** Returns a function giving a collection's group, or the collection itself if it has none. */
export const createCollectionGroupLookup = (
  groups: CollectionGroups,
): ((collection: string) => string) => {
  const groupByKey = new Map<string, string>();
  Object.entries(groups).forEach(([group, collections]) =>
    collections.forEach((collection) => {
      if (!groupByKey.has(keyOf(collection))) groupByKey.set(keyOf(collection), group);
    }),
  );
  return (collection) => groupByKey.get(keyOf(collection)) ?? collection;
};
