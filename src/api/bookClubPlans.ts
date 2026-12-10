import { handleApiError } from "./utils";

export interface BookClubAssignment {
  club_name?: string;
  clubName?: string;
  title?: string;
  month_number?: number;
  monthNumber?: number;
  assigned_date?: string | null;
  assignedDate?: string | null;
  dateStart?: string | null;
  week_number?: number;
  weekNumber?: number;
  weekStart?: number;
  reference_barcode?: string | null;
  referenceBarcode?: string | null;
  notes?: string | null;
}

export interface BookClubLastAssignment {
  assignments?:
    | Record<string, BookClubAssignment[]>
    | BookClubAssignment[]
    | null;
}

export interface BookClubPlan {
  id: number;
  name: string;
  description?: string | null;
  status?: string;
  updated_at?: string;
  last_assignment?: BookClubLastAssignment | null;
}

interface BookClubPlansResponse {
  plans?: BookClubPlan[];
}

interface BookClubPlanResponse {
  plan?: BookClubPlan;
}

export async function fetchBookClubPlans(
  serverlessUrl: string,
): Promise<BookClubPlan[]> {
  const response = await fetch(`${serverlessUrl}/book-club-plans`);
  await handleApiError(response);

  const data = (await response.json()) as BookClubPlansResponse;
  if (!data || !Array.isArray(data.plans)) {
    throw new Error("The book club plans response did not include a plans list.");
  }
  return data.plans;
}

export async function fetchBookClubPlan(
  serverlessUrl: string,
  planId: number,
): Promise<BookClubPlan> {
  const response = await fetch(
    `${serverlessUrl}/book-club-plans/${encodeURIComponent(planId)}`,
  );
  await handleApiError(response);

  const data = (await response.json()) as BookClubPlanResponse;
  if (!data || !data.plan) {
    throw new Error("The book club plan response did not include a plan.");
  }
  return data.plan;
}
