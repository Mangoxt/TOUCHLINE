import type { Career, NewsItem } from "../types";

const MAX_NEWS = 120;

/** Add one item to the world news feed. The newest item comes first. */
export function addNews(career: Career, item: Omit<NewsItem, "id">) {
  const id = `${item.date}-${item.kind}-${(career.news?.length ?? 0)}-${item.title.length}`;
  if (career.news?.some((n) => n.id === id)) return;
  career.news = [{ id, ...item }, ...(career.news ?? [])].slice(0, MAX_NEWS);
}

/** Read the feed, newest first. */
export function newsOf(career: Career): NewsItem[] {
  return career.news ?? [];
}
