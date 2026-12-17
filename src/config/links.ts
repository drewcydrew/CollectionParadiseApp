// Public links into the Collection Paradise Guide (documentation site).
export const GUIDE_URL = "https://collectionparadise.com.au";

/** A Guide docs page, e.g. guideDocUrl("analysis/analysis-screen"). */
export const guideDocUrl = (path: string) => `${GUIDE_URL}/docs/${path}`;

export const PRIVACY_POLICY_URL = guideDocUrl("privacy-policy/privacy-policy");
