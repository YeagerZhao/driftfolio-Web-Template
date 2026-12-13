import { CMS_SCHEMA_VERSION, NOTION_API_VERSION } from "./schema.mjs";

const rich = (text, url) => {
  const result = [];
  for (let offset = 0; offset < text.length; offset += 1900) {
    result.push({ type: "text", text: { content: text.slice(offset, offset + 1900), ...(url ? { link: { url } } : {}) } });
  }
  return result;
};
const block = (type, text) => ({ object: "block", type, [type]: { rich_text: rich(text) } });
const paragraph = text => block("paragraph", text);
const heading = text => block("heading_2", text);
const bullet = text => block("bulleted_list_item", text);
const step = text => block("numbered_list_item", text);

/** Pure block builder: it neither creates nor publishes a Notion page. */
export function buildTemplateGuide({ repoUrl, templateVersion = "0.1.0" } = {}) {
  if (typeof templateVersion !== "string" || !templateVersion.trim() || templateVersion.length > 120 || /[\r\n]/.test(templateVersion)) {
    throw new Error("Provide a short templateVersion string");
  }
  if (repoUrl !== undefined) {
    const url = new URL(repoUrl);
    if (url.protocol !== "https:" || url.username || url.password || repoUrl.length > 2000) throw new Error("repoUrl must be an HTTPS link without credentials");
    repoUrl = url.toString();
  }
  const blocks = [
    { object: "block", type: "heading_1", heading_1: { rich_text: rich("Notion Site Starter · CMS 模板") } },
    paragraph("在 Notion 写作，用一个 Next.js 项目展示文章、项目、旅程和个人介绍。所有演示文字与媒体都可以替换。Write in Notion; make the site your own."),
    paragraph("Coastline · 模板版本 " + templateVersion + " · CMS schema " + CMS_SCHEMA_VERSION + " · Notion API " + NOTION_API_VERSION + "。本页和示例不包含作者 Token；也不要在这里填写你自己的 Token。"),
    heading("先从这里开始"),
    step("点击右上角「复制」，将本页和四个实体库一起复制到你的私有工作区。打开副本，复制副本父页链接。"),
    step("创建只读 Notion 内部连接，在副本的「••• → 连接」中添加该连接。只在 Vercel 的环境变量里填写密钥。"),
    step("在 Vercel 填入连接密钥 NOTION_API_KEY 与副本链接 NOTION_CMS_PARENT_PAGE_ID，保留 CONTENT_SOURCE=notion。构建会自动校验四个库与相册关联。"),
    repoUrl ? {object:"block",type:"numbered_list_item",numbered_list_item:{rich_text:rich("使用我的副本部署到 Vercel / Deploy with my Notion copy", "https://vercel.com/new/clone?repository-url=" + encodeURIComponent(repoUrl) + "&env=CONTENT_SOURCE,NOTION_API_KEY,NOTION_CMS_PARENT_PAGE_ID&envDefaults=%7B%22CONTENT_SOURCE%22%3A%22notion%22%7D&envLink=" + encodeURIComponent(repoUrl + "/blob/main/docs/deployment.md"))}} : step("连接自己的 Vercel 项目，使用 npm run build 构建。"),
    step("日常直接在 Notion 编辑即可；Markdown CLI、Codex Skills 和 OSS 上传都是可选增强。无需 Codex 也能运行网站和发布内容。"),
    heading("四个库分别管理什么"),
    bullet("Content：文章和项目共用一个实体库。ContentType 区分 blog/product，Language 区分 zh/en；正文写在记录页面中。"),
    bullet("Journey：相册、视频和图文条目，保存标题、语言、Slug、日期、地点、简介、封面与视频 URL。"),
    bullet("JourneyPhoto：一张照片一条记录，通过 Journey relation 关联相册；填写 ImageUrl、ImageWidth、ImageHeight、Alt、Order 和 Published。同一照片可关联中英文相册记录。"),
    bullet("About：SectionType 区分 profile、timeline、highlight。Period 使用日期或日期范围；每种语言最多一条已发布 profile。"),
    heading("五章入门演示"),
    bullet("1. 认识这个内容网站 / How this content site works — how-it-works：了解同一个 Next.js 应用中的内容、界面与缓存。"),
    bullet("2. 连接自己的 Notion / Connect your own Notion — connect-notion：准备四库、授权 Connection、配置自己的数据源。"),
    bullet("3. 发布与更新内容 / Publish and update content — publish-content：学习直接编辑、Published 和可选 Markdown 发布。"),
    bullet("4. 把网站改成自己的 / Make the site your own — make-it-yours：修改名称、字体、颜色、组件与自己的素材。"),
    bullet("5. 部署与长期维护 / Deploy and maintain — deploy-and-maintain：完成一次 Next.js 部署，理解刷新、升级和恢复。"),
    paragraph("另有「海岛航线图」项目、三个双语相册、九张几何插画和双语 About 示例。演示是可修改的起点，不会自动同步到你的正式内容。"),
    heading("字段与发布规则"),
    paragraph("Content 的 ContentType + Language + Slug 唯一；Journey 的 Language + Slug 唯一。Slug 使用稳定的小写字母、数字和连字符；中英译文使用相同类型与 Slug，对应独立记录。"),
    paragraph("Published 只控制网站公开查询，不会把 Notion 页面本身变成公开页面。只有在你自己的部署已连接这些库时，勾选的内容才可能进入该网站。Notion 的分享与发布权限另行管理。"),
    paragraph("本模板中演示记录可以勾选 Published，便于连接后预览。创建自己的草稿时请取消勾选，完成审核后再发布。取消发布并刷新后退出网站查询；已公开媒体 URL 不会因此自动撤销访问。"),
    heading("本地与部署配置"),
    paragraph("只填写下面三项。使用自定义域名时可以补充 NEXT_PUBLIC_SITE_URL。高级用法可手动配置四个 data source ID，详见仓库指南。"),
    { object: "block", type: "code", code: { language: "plain text", rich_text: rich("CONTENT_SOURCE=notion\nNOTION_API_KEY=\nNOTION_CMS_PARENT_PAGE_ID="), caption: [] } },
    paragraph("运行 npm run check:notion 做只读 schema、关系和内容检查。网站凭据只用于服务端读取；初始化或本地发布需要相应写权限，OSS 写入凭据只留在发布工作站。"),
    paragraph("直接编辑后等待缓存重新验证；需要即时更新时使用鉴权刷新命令。刷新成功表示失效已调用，不代表全部页面已预热或所有浏览器立即更新。"),
    heading("媒体与图库"),
    paragraph("正文可以直接使用 Notion 原生图片。图库以长期可公开访问的 ImageUrl 加明确宽高为基础，填写 Alt 并关联有效相册。演示图来自仓库的原创海岸主题，请换成你有权使用的素材。"),
    paragraph("普通图片 URL 不会自动得到 OSS 的 S/M/L 派生能力。不要把 Notion 临时签名链接复制成长期 ImageUrl；也不要假定任意图床都能自动探测尺寸。"),
    paragraph("Notion 画廊视图使用页面封面作为预览来源；单独填写 ImageUrl 不会自动设置封面。网站读取仍以 ImageUrl 和尺寸字段为准。"),
    heading("复制后的检查"),
    bullet("四个库都是自己工作区中的实体库，父页链接指向个人副本。"),
    bullet("JourneyPhoto → Journey 关系指向新库，示例照片关联新相册；中英文内容、日期和图片尺寸完整。"),
    bullet("用自己的 Connection 完成授权；没有复制或公开任何来源工作区的 Token。先通过检查和本地预览，再连接自己的正式域名。"),
    heading("许可与分享状态"),
    paragraph("代码、原创文字和插画采用 MIT 许可。请保留版权与许可声明。第三方字体和依赖遵循各自许可。"),
  ];
  if (repoUrl) blocks.push({ object: "block", type: "paragraph", paragraph: { rich_text: rich("独立工程与使用说明 / Project and instructions", repoUrl) } });
  return blocks;
}

// Configuration shape follows the official Views API guide:
// https://developers.notion.com/guides/data-apis/working-with-views
// Returned entries deliberately omit database_id/data_source_id; the caller
// supplies those after creating or retrieving its own four databases.
export function viewPresets(name, sourceProperties) {
  if (!sourceProperties || typeof sourceProperties !== "object") throw new Error("Pass the retrieved data source properties, including property IDs");
  const propertyIds = new Set();
  for (const value of Object.values(sourceProperties)) {
    if (typeof value?.id !== "string" || !value.id) continue;
    if (propertyIds.has(value.id)) throw new Error("Duplicate property ID in " + name);
    propertyIds.add(value.id);
  }
  const columns = visibleNames => {
    const visible = visibleNames.map(key => {
      const id = sourceProperties[key]?.id;
      if (typeof id !== "string" || !id) throw new Error(name + "." + key + " is missing its retrieved property ID");
      return { property_id: id, visible: true };
    });
    const shown = new Set(visible.map(value => value.property_id));
    return [...visible, ...[...propertyIds].filter(id => !shown.has(id)).map(property_id => ({ property_id, visible: false }))];
  };
  const table = (label, visibleNames, extra = {}) => ({ name: label, type: "table", configuration: { type: "table", properties: columns(visibleNames), wrap_cells: true }, ...extra });
  const equals = (property, value) => ({ property, select: { equals: value } });
  const dateSort = [{ property: "Date", direction: "descending" }];
  if (name === "Content") {
    const visible = ["Title", "ContentType", "Language", "Slug", "Published", "Date", "Tags"];
    return [
      table("全部内容", visible, { sorts: dateSort }),
      table("文章", visible, { filter: equals("ContentType", "blog"), sorts: dateSort }),
      table("项目", [...visible, "Status", "ProductUrl"], { filter: equals("ContentType", "product"), sorts: dateSort }),
      table("草稿", visible, { filter: { property: "Published", checkbox: { equals: false } }, sorts: dateSort }),
    ];
  }
  if (name === "Journey") {
    const visible = ["Title", "Language", "Type", "Slug", "Date", "Place", "Published"];
    return [
      table("相册", visible, { filter: equals("Type", "album"), sorts: dateSort }),
      table("视频", visible, { filter: { or: [equals("Type", "vlog"), equals("Type", "anime-edit")] }, sorts: dateSort }),
    ];
  }
  if (name === "JourneyPhoto") {
    const sorts = [{ property: "Order", direction: "ascending" }, { property: "Name", direction: "ascending" }];
    return [
      table("照片清单", ["Name", "Journey", "ImageUrl", "ImageWidth", "ImageHeight", "Alt", "Order", "Published"], { sorts }),
      { name: "画廊", type: "gallery", sorts, configuration: { type: "gallery", properties: columns(["Name", "Journey", "Order", "Published"]), cover: { type: "page_cover" }, cover_size: "medium", cover_aspect: "contain" } },
    ];
  }
  if (name === "About") {
    const visible = ["Title", "SectionType", "Language", "Published", "Period", "Headline", "Description"];
    return [
      table("个人介绍", [...visible, "Subheadline", "Intro"], { filter: equals("SectionType", "profile") }),
      table("经历", [...visible, "Place", "ItemType"], { filter: equals("SectionType", "timeline"), sorts: [{ property: "Period", direction: "descending" }] }),
      table("亮点", [...visible, "ItemType"], { filter: equals("SectionType", "highlight"), sorts: [{ property: "Period", direction: "descending" }] }),
    ];
  }
  throw new Error("Unknown template database " + name);
}
