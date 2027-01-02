const hasAiredCache: { [key: string]: boolean } = {};

export function hasAired(date: string) {
  // null/undefined/空串视为未播出（TMDB 未定档的分集 air_date 为 null，new Date(null) 会变成 1970 被误判已播出）
  if (!date) return false;
  if (hasAiredCache[date]) return hasAiredCache[date];

  const now = new Date();
  const airDate = new Date(date);

  hasAiredCache[date] = airDate < now;
  return hasAiredCache[date];
}
