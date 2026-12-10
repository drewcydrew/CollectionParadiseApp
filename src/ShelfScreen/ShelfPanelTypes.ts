import type { Book } from "../types/types";
import type {
  SimpleSearchMatchQuality,
  SimpleSearchResult,
} from "../api/results";

export type { SimpleSearchMatchQuality, SimpleSearchResult };

export type SelectedImage = {
  uri: string;
  width: number;
  height: number;
};

export type ShelfRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type ShelfTitleSearchEntry = {
  id: string;
  origin: "detected" | "manual";
  title: string;
  author: string;
  /** Vision model confidence (0-1) for detected entries. */
  detectedConfidence?: number;
  results: SimpleSearchResult[];
  selectedResultIndex: number | null;
  hasSearched: boolean;
  isSearching: boolean;
  isLimited: boolean;
  error: string | null;
};

export type MasterListSelection = {
  entryId: string;
  sourceTitle: string;
  sourceAuthor: string;
  book: Book;
  matchQuality: SimpleSearchMatchQuality;
  copyCount: number;
};

export type ShelfEntryField = "title" | "author";

export type ShelfPanelColours = {
  background: string;
  border: string;
  idleText: string;
  panelBackground: string;
  primary: string;
  text: string;
  textSecondary: string;
  warning: string;
};
