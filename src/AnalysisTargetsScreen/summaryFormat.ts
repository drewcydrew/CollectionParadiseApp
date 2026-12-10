/** "just now", "5 min ago", "2 h ago" for a last-updated timestamp. */
export const formatUpdatedAgo = (updatedAt: number | null | undefined, now: number): string | null => {
  if (updatedAt === null || updatedAt === undefined) return null;
  const seconds = Math.max(0, Math.floor((now - updatedAt) / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  return `${Math.floor(minutes / 60)} h ago`;
};
