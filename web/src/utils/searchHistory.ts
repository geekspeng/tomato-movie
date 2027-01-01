const KEY = "__MW::search-history";
const MAX_ITEMS = 10;

/** 浏览器本地搜索历史（最近优先、去重、最多 10 条） */
export function loadSearchHistory(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(raw) ? raw.filter((i) => typeof i === "string") : [];
  } catch {
    return [];
  }
}

export function addSearchHistory(query: string): string[] {
  const list = [query, ...loadSearchHistory().filter((item) => item !== query)].slice(0, MAX_ITEMS);
  localStorage.setItem(KEY, JSON.stringify(list));
  return list;
}

export function removeSearchHistory(query: string): string[] {
  const list = loadSearchHistory().filter((item) => item !== query);
  localStorage.setItem(KEY, JSON.stringify(list));
  return list;
}

export function clearSearchHistory(): string[] {
  localStorage.removeItem(KEY);
  return [];
}
