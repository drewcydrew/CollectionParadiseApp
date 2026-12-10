export interface StandingOrderThreshold {
  id: number;
  checkout_threshold: number;
  order_quantity: number;
}

export interface StandingOrderThresholdsResponse {
  success: true;
  thresholds: StandingOrderThreshold[];
}

const MIN_THRESHOLD_COUNT = 3;
const MAX_THRESHOLD_COUNT = 8;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const parseNumericValue = (value: unknown, label: string): number => {
  const parsed =
    typeof value === "number"
      ? value
      : typeof value === "string" && value.trim()
        ? Number(value)
        : NaN;

  if (!Number.isFinite(parsed)) {
    throw new Error(`${label} must be a finite number`);
  }

  return parsed;
};

const normalizeThresholds = (value: unknown): StandingOrderThreshold[] => {
  if (
    !Array.isArray(value) ||
    value.length < MIN_THRESHOLD_COUNT ||
    value.length > MAX_THRESHOLD_COUNT
  ) {
    throw new Error(
      `Standing-order thresholds must contain between ${MIN_THRESHOLD_COUNT} and ${MAX_THRESHOLD_COUNT} tiers`,
    );
  }

  let previousThreshold = -Infinity;

  return value.map((tier, index) => {
    if (!isRecord(tier)) {
      throw new Error(`Standing-order threshold tier ${index + 1} is invalid`);
    }

    const id = parseNumericValue(tier.id, `Tier ${index + 1} id`);
    const checkoutThreshold = parseNumericValue(
      tier.checkout_threshold,
      `Tier ${index + 1} checkout_threshold`,
    );
    const orderQuantity = parseNumericValue(
      tier.order_quantity,
      `Tier ${index + 1} order_quantity`,
    );

    if (!Number.isInteger(id) || id < 1) {
      throw new Error(`Tier ${index + 1} id must be a positive integer`);
    }
    if (checkoutThreshold < 0) {
      throw new Error(
        `Tier ${index + 1} checkout_threshold must be non-negative`,
      );
    }
    if (!Number.isInteger(orderQuantity) || orderQuantity !== index + 1) {
      throw new Error(
        `Tier ${index + 1} order_quantity must be ${index + 1}`,
      );
    }
    if (checkoutThreshold <= previousThreshold) {
      throw new Error(
        "Standing-order checkout_threshold values must be strictly increasing",
      );
    }

    previousThreshold = checkoutThreshold;
    return {
      id,
      checkout_threshold: checkoutThreshold,
      order_quantity: orderQuantity,
    };
  });
};

export const fetchStandingOrderThresholds = async (
  serverlessUrl: string,
): Promise<StandingOrderThresholdsResponse> => {
  const baseUrl = serverlessUrl.trim().replace(/\/+$/, "");
  if (!baseUrl) {
    throw new Error("The API endpoint is not configured");
  }

  const response = await fetch(`${baseUrl}/standing-orders-thresholds`);
  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(
      `Failed to fetch standing-order thresholds (HTTP ${response.status}): ${
        errorText || response.statusText
      }`,
    );
  }

  const data: unknown = await response.json();
  if (!isRecord(data) || data.success !== true) {
    const responseError =
      isRecord(data) && typeof data.error === "string" ? data.error : null;
    throw new Error(
      responseError || "Failed to fetch standing-order thresholds",
    );
  }

  return {
    success: true,
    thresholds: normalizeThresholds(data.thresholds),
  };
};
