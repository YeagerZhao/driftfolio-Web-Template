// Controlled defaults for local publishing, with bilingual display labels.
// The UI discovers available categories from published Notion Tags, not this list.
export const BLOG_CATEGORIES = Object.freeze([
  Object.freeze({ tag: "技术分享", label: Object.freeze({ zh: "技术分享", en: "Tech Sharing" }) }),
  Object.freeze({ tag: "个人思考", label: Object.freeze({ zh: "个人思考", en: "Personal Reflections" }) }),
  Object.freeze({ tag: "旅程游记", label: Object.freeze({ zh: "旅程游记", en: "Travel Notes" }) }),
]);

const categoryByTag = new Map(BLOG_CATEGORIES.map(category => [category.tag, category]));
const allowedCategories = BLOG_CATEGORIES.map(category => category.tag).join("、");

/** @param {string} tag @param {"zh" | "en"} locale */
export function blogCategoryLabel(tag, locale) {
  return categoryByTag.get(tag)?.label[locale] ?? tag;
}

/** @param {unknown} tags @returns {string[]} */
export function normalizeBlogTags(tags) {
  if (!Array.isArray(tags) || tags.length === 0) {
    throw new Error(`manifest.tags for blog must be a non-empty array; choose at least one category: ${allowedCategories}`);
  }
  const invalid = tags.filter(tag => typeof tag !== "string" || !categoryByTag.has(tag));
  if (invalid.length) {
    throw new Error(`Invalid blog category in manifest.tags: ${invalid.map(String).join(", ")}; allowed categories: ${allowedCategories}`);
  }
  const selected = new Set(tags);
  return BLOG_CATEGORIES.filter(category => selected.has(category.tag)).map(category => category.tag);
}
