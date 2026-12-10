import { AcquisitionResultBook } from "../api/acquisitionsSearch";

export type HoldingStatusCategory = "available" | "onLoan" | "missing" | "lost";

export const getStatusCategory = (rawStatus?: string | null): HoldingStatusCategory => {
  const status = (rawStatus ?? "").trim().toUpperCase();
  if (["ON-LOAN", "HOLDS", "INTRANSIT", "INSTRANSIT"].includes(status)) {
    return "onLoan";
  }
  if (status === "MISSING") {
    return "missing";
  }
  if (["LOST-ASSUM", "LOST-CLAIM"].includes(status)) {
    return "lost";
  }
  return "available";
};

export const STATUS_CATEGORY_LABELS: Record<HoldingStatusCategory, string> = {
  available: "Available",
  onLoan: "On Loan",
  missing: "Missing",
  lost: "Lost / Assumed Lost",
};

export interface HoldingCopy {
  id: string;
  barcode: string;
  libraryCode: string;
  collection?: string;
  callNumber?: string;
  rawStatus: string;
  statusCategory: HoldingStatusCategory;
  createdDate?: string;
  createdYear?: number | null;
  matchType: "isbn" | "author_title" | null;
  rawBook: AcquisitionResultBook;
}

export interface BranchHoldingSummary {
  libraryCode: string;
  totalCount: number;
  availableCount: number;
  onLoanCount: number;
  missingCount: number;
  lostCount: number;
}

export interface GroupedHoldingEntry {
  entryKey: string;
  title: string;
  author: string;
  coverUrl?: string;
  isbn?: string;
  matchType: "isbn" | "author_title" | null;
  publisher?: string;
  latestCreatedDate?: string;
  allCopies: HoldingCopy[];
  filteredCopies: HoldingCopy[];
  branchBreakdown: BranchHoldingSummary[];
  filteredBranchBreakdown: BranchHoldingSummary[];
  statusBreakdown: Record<HoldingStatusCategory, number>;
  filteredStatusBreakdown: Record<HoldingStatusCategory, number>;
}

export interface LibraryOption {
  libraryCode: string;
  copyCount: number;
  titleCount: number;
}
