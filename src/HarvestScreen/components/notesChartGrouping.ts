export const NOTES_BLANK_LABEL = "No notes";
export const NOTES_OTHER_LABEL = "Other";
export const NOTES_GROUP_LIMIT = 50;

export function normaliseNoteKey(note: string | null | undefined): string | null {
  const key = (note ?? "").trim().replace(/\s+/g, " ").toLowerCase();
  return key || null;
}

// Groups free-text notes case- and whitespace-insensitively, keeping the most common
// groups and bucketing the rest so the chart stays readable.
export function buildNotesGrouping(
  notes: (string | null | undefined)[],
  limit: number = NOTES_GROUP_LIMIT,
) {
  const counts = new Map<string, number>();
  const labels = new Map<string, string>();

  notes.forEach((note) => {
    const key = normaliseNoteKey(note);
    if (!key) return;
    counts.set(key, (counts.get(key) ?? 0) + 1);
    if (!labels.has(key)) {
      labels.set(key, (note ?? "").trim().replace(/\s+/g, " "));
    }
  });

  const topKeys = new Map<string, string>();
  Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .forEach(([key]) => topKeys.set(key, labels.get(key) ?? key));

  return (note: string | null | undefined): string => {
    const key = normaliseNoteKey(note);
    if (!key) return NOTES_BLANK_LABEL;
    return topKeys.get(key) ?? NOTES_OTHER_LABEL;
  };
}
