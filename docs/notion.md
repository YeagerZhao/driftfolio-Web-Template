# Notion 模板与 schema

整页模板包含四个实体库、33 条演示记录和 11 个编辑视图。按[部署说明](deployment.md)复制或自行初始化。网站支持填写副本父页链接自动发现四库。

- Content：Blog/Product，Title、ContentType、Language、Slug、Summary、Date、Tags、Published、Featured、CoverImage、Status、ProductUrl。
- Journey：相册与视频，Title、Language、Slug、Type、Date、Place、Summary、Feeling、CoverImageUrl、VideoUrl、Published，以及封面宽高。
- JourneyPhoto：Name、Journey relation、ImageUrl、ImageWidth、ImageHeight、Alt、Order、Published，以及可选说明和拍摄日期。
- About：Title、SectionType、Language、Published、介绍与经历字段；Period 是 date，可填写 date range。

完整字段与类型以 tools/notion/schema.mjs 为准。字段存在不意味着每条记录都必填，profile、timeline、product、video 分别有条件要求。

## 初始化

先创建空父页，给自己的 Connection 授权。配置 NOTION_CMS_PARENT_PAGE_ID 后运行 setup 的计划模式。确认目标后显式 --apply；不要把工具指向个人站的正式 CMS。

重复初始化应复用已记录、已验证的库；部分失败后重跑继续。多候选、字段类型错误或关系目标不符必须停止处理，不能静默删改现有数据。初始化与破坏性迁移分开。

复制后应再次检查四个新 data source ID 和 JourneyPhoto→新 Journey 关系，不要沿用作者 ID。复制模板不复制作者 Token。

## 发布规则

Content 使用 (ContentType, Language, Slug) 唯一键；Journey 使用 (Language, Slug)。每种语言至多一个已发布 About profile。未勾 Published 的内容不参与网站公开查询。

中英文是独立内容记录。相同类型和 Slug 关联译文；缺译文时不会伪造翻译页面。

Blog 发布器默认分类是技术分享、个人思考、旅程游记。直接在 Notion 增加标签后，界面会汇总已发布的实际 Tags；Product 不限于这三类。

## 图片

正文可在 Notion 原生插图。图库基础路径是 ImageUrl 加明确宽高，并关联已发布 Journey；当前不把图库 Files 上传宣传成自动支持。

OSS 支持现有动态 S/M/L 派生。普通 URL 使用原地址回退，不自动获得 OSS 派生能力。不要复制其他人的图片测量和预览索引。

## 版本

模板发行版本、配置版本、CMS schema、Notion API 和 DTO/AST 分别管理。当前 CMS schema 为 1，DTO/AST 为 1，API 固定 2025-09-03。更新 API 时审查追加位置与归档语义；字段改类型和关系目标变更需要独立迁移和备份。

官方说明：
- https://www.notion.com/help/duplicate-public-pages
- https://developers.notion.com/guides/authorization/overview
- https://developers.notion.com/guides/get-started/upgrade-guide-2025-09-03

## 模板编辑视图

Content：全部内容、文章、项目、草稿。Journey：相册、视频。JourneyPhoto：照片清单、画廊。About：个人介绍、经历、亮点。视图配置和页内说明由 tools/notion/template-content.mjs 提供；视图使用实际数据源的 property ID，不携带固定工作区 ID。

用于 Notion 的 PNG 插画位于 docs/media，网站的 SVG 原图位于 public。替换图库图片时更新 ImageUrl、尺寸、Alt 和页面封面。
