import { useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSettings } from "../context/EndpointSettings";
import { loadCollectionGroups, type CollectionGroups } from "../utils/collectionGroupings";

const NO_GROUPS: CollectionGroups = {};
const storageKey = (serverlessUrl: string) => `collectionGroups:${serverlessUrl}`;

/**
 * The current server's collection groups, for screens that show them. Empty until loaded.
 * The last copy from the server is kept on the device so saved crops still group offline.
 */
export const useCollectionGroups = (): CollectionGroups => {
  const { serverlessUrl } = useSettings();
  const [state, setState] = useState({ serverlessUrl, groups: NO_GROUPS });

  useEffect(() => {
    if (!serverlessUrl) return;
    let isCurrent = true;
    const load = async () => {
      try {
        const groups = await loadCollectionGroups(serverlessUrl);
        if (isCurrent) setState({ serverlessUrl, groups });
        await AsyncStorage.setItem(storageKey(serverlessUrl), JSON.stringify(groups));
      } catch (error) {
        console.warn("[useCollectionGroups] Could not load from the server:", error);
        const saved = await AsyncStorage.getItem(storageKey(serverlessUrl)).catch(() => null);
        if (isCurrent && saved) setState({ serverlessUrl, groups: JSON.parse(saved) });
      }
    };
    void load();
    return () => {
      isCurrent = false;
    };
  }, [serverlessUrl]);

  return state.serverlessUrl === serverlessUrl ? state.groups : NO_GROUPS;
};
