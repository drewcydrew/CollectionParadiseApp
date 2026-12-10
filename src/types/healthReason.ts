export type HealthReason = "doa" | "dead" | "grubby" | "age";

export const HEALTH_REASON_ORDER: readonly HealthReason[] = ["doa", "dead", "grubby", "age"];

export const HEALTH_REASON_LABELS: Record<HealthReason, string> = {
  doa: "DOA",
  dead: "Dead",
  grubby: "Grubby",
  age: "Old",
};

export const normaliseHealthReasons = (values: unknown): HealthReason[] => {
  if (!Array.isArray(values)) return [];
  const known = new Set(values.filter((value): value is HealthReason =>
    HEALTH_REASON_ORDER.includes(value as HealthReason),
  ));
  return HEALTH_REASON_ORDER.filter((reason) => known.has(reason));
};
