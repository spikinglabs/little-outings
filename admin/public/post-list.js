// The Posts panel's full list: every post, searchable, sortable and in pages, so an older post is still easy to
// find once there are many. Plain functions so tests can check the order without a browser.

export const PAGE = 20;

/** The day a post was made (the API's `made`, else the day it was last drawn). */
export const madeOf = (s) => String(s.made ?? s.updated ?? "").slice(0, 10);

/** Whether a post's last day (`until`) is before today; posts without one never end. */
export const ended = (s, today) => Boolean(s.until) && String(s.until) < today;

const byCode = (a, b) => String(a.code).localeCompare(String(b.code));
const newest = (a, b) => madeOf(b).localeCompare(madeOf(a)) || String(b.updated ?? "").localeCompare(String(a.updated ?? "")) || byCode(a, b);
const name = (s) => String(s.label || s.title || "");

/** The orders the list offers, the first one the default. */
export const SORTS = [
  { id: "newest", label: "Newest first", cmp: newest },
  { id: "oldest", label: "Oldest first", cmp: (a, b) => -newest(a, b) },
  { id: "updated", label: "Last changed", cmp: (a, b) => String(b.updated ?? "").localeCompare(String(a.updated ?? "")) || byCode(a, b) },
  // Soonest last day first; posts without one at the end.
  { id: "ending", label: "Last day, soonest", cmp: (a, b) => (a.until ? 0 : 1) - (b.until ? 0 : 1) || String(a.until ?? "").localeCompare(String(b.until ?? "")) || newest(a, b) },
  { id: "name", label: "Name", cmp: (a, b) => name(a).localeCompare(name(b), "zh") || byCode(a, b) },
  { id: "code", label: "Code A–Z", cmp: byCode },
  { id: "cards", label: "Most cards", cmp: (a, b) => (b.pictures?.length ?? 0) - (a.pictures?.length ?? 0) || newest(a, b) },
];

/** Which posts to show: all, only running ones (no last day, or not past it) or only ended ones. */
export const SHOWS = [
  { id: "all", label: "All posts", keep: () => true },
  { id: "running", label: "Running", keep: (s, today) => !ended(s, today) },
  { id: "ended", label: "Ended", keep: (s, today) => ended(s, today) },
];

/** Posts whose code, label, title or dates contain every word typed. */
export function matches(s, q) {
  const words = String(q ?? "").trim().toLowerCase().split(/\s+/).filter(Boolean);
  const hay = `${s.code} ${s.label ?? ""} ${s.title ?? ""} ${madeOf(s)} ${String(s.updated ?? "").slice(0, 10)} ${s.until ?? ""}`.toLowerCase();
  return words.every((w) => hay.includes(w));
}

/** One page of the list: the posts on it, the page number (kept in range), how many pages and how many posts. */
export function listPage(sets, { q = "", sort = "newest", show = "all", page = 1, today, size = PAGE } = {}) {
  const order = (SORTS.find((s) => s.id === sort) ?? SORTS[0]).cmp;
  const keep = (SHOWS.find((s) => s.id === show) ?? SHOWS[0]).keep;
  const all = sets.filter((s) => keep(s, today) && matches(s, q)).sort(order);
  const pages = Math.max(1, Math.ceil(all.length / size));
  const at = Math.min(Math.max(1, Math.floor(Number(page)) || 1), pages);
  return { rows: all.slice((at - 1) * size, at * size), page: at, pages, total: all.length };
}
