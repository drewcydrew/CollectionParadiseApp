/**
 * Removes any text before the first digit, e.g. "F 641.5941 BLUM" -> "641.5941 BLUM".
 * Values with no digit, or nothing before the first digit, are returned unchanged.
 */
export const stripLeadingCallNumberText = (value?: string): string | undefined => {
  if (!value) return value;
  const digitIndex = value.search(/\d/);
  if (digitIndex <= 0) return value;
  return value.slice(digitIndex);
};
