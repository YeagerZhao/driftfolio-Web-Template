export const ui = {
  more: { zh: "了解更多", en: "More about me" },
  viewAll: { zh: "查看全部", en: "View all" },
  recentProjects: { zh: "最近项目", en: "Recent projects" },
  recentPosts: { zh: "最近文章", en: "Recent writing" },
  recentJourneys: { zh: "最近旅程", en: "Recent journeys" },
  detail: { zh: "查看介绍", en: "Read more" },
  visit: { zh: "访问链接", en: "Visit link" },
  about: { zh: "关于我", en: "About me" },
  eduWork: { zh: "教育与经历", en: "Education & experience" },
  education: { zh: "教育经历", en: "Education" },
  experience: { zh: "工作 / 实习", en: "Work & internship" },
  favorite: { zh: "生活记录", en: "Highlights" },
  findMe: { zh: "在这些平台找到我", en: "Find me here" },
  myProduct: { zh: "My Product", en: "My Product" },
  myBlog: { zh: "My Blog", en: "My Blog" },
  myJourney: { zh: "My Journey", en: "My Journey" },
  search: { zh: "搜索关键词…", en: "Search…" },
  noResult: { zh: "没有找到相关内容", en: "No matching results" },
  all: { zh: "全部", en: "All" },
  loadingMore: { zh: "加载更多…", en: "Loading more…" },
  allLoaded: { zh: "已经到底啦", en: "You've reached the end" },
};

export function formatDisplayDate(date: string) {
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return date;
  const year = parsed.getFullYear();
  const month = String(parsed.getMonth() + 1).padStart(2, "0");
  const day = String(parsed.getDate()).padStart(2, "0");
  return `${year} · ${month} · ${day}`;
}

/** Year + month only, e.g. `2026 · 06`. Used on product cards where the
 *  day-precision of `formatDisplayDate` is too noisy. */
export function formatYearMonth(date: string) {
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return date;
  const year = parsed.getFullYear();
  const month = String(parsed.getMonth() + 1).padStart(2, "0");
  return `${year} · ${month}`;
}

/** Map Product.status → bilingual label + the Badge component's status
 *  prop. Keeps the three pieces in one place so we never drift between
 *  the Notion select value, the display text, and the visual tone. */
export const productStatusInfo: Record<
  "completed" | "active" | "planned",
  { label: { zh: string; en: string }; badge: "done" | "active" | "idea" }
> = {
  completed: {
    label: { zh: "已完成", en: "Completed" },
    badge: "done",
  },
  active: {
    label: { zh: "进行中", en: "In Progress" },
    badge: "active",
  },
  planned: {
    label: { zh: "计划中", en: "Planned" },
    badge: "idea",
  },
};
