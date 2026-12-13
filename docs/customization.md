# 把 Coastline 改成自己的站点

Coastline 是模板的默认演示名。仓库名、站点名和 Notion 父页名可以分别设置。

![可替换的海岸插画](media/coast.png)

## 先改首页

打开 `src/config/site.ts`。修改 `name`、`author`、`headline`、`intro` 和 `description`，分别对应站点名、页脚作者、首页标题、首屏介绍和搜索摘要。中文和英文各写一份。社交链接填在 `socialLinks`，留空会隐藏这组链接。正式域名由 `NEXT_PUBLIC_SITE_URL` 指定。

首页文章、项目和旅程来自当前内容源。默认最多展示两篇文章、两个项目和两组旅程，项目优先展示精选项。修改顺序和布局请编辑 `src/ui/views/home/HomeView.tsx`。菜单图标在 `src/ui/components/navigation/SiteNav.tsx`，浏览器图标在 `src/app/icon.svg`。

## 换颜色和插画

| 文件 | 作用 |
| --- | --- |
| `src/ui/tokens.css` | 纸白背景、墨色正文、钴蓝强调色、焦点色、本地可变字体、行宽 |
| `src/ui/styles/coast.css` | 导航、首页、封面、栏目页、手机目录 |
| `src/ui/styles/index.css` | 基础排版、阅读视图、正文块和键盘焦点 |
| `public/coast.svg` | 首页静态图与栏目图 |
| `public/demo/sunset.svg` | 演示项目封面 |
| `public/demo/study-*.svg` | 九张演示图库图片 |

首页静态图比例为 1600 × 600。桌面视差使用 public/sky.svg、sea.svg 和 cape.svg 三个同尺寸图层。换图时请同步更换这三个图层和静态图，或在 src/ui/effects/SceneHero.tsx 中保留单张图片。夜景位于 public/night.svg，纸纹和撕边分别位于 grain.svg、edge.svg 与 mount.svg。首页文案和身份标签在 siteConfig 中修改，双行标题通过换行符控制。使用有权分发的素材，并更新第三方声明和 README 截图。

## 改内容

在演示模式下，`examples/demo/content.json` 管理列表和项目封面，正文在 `examples/demo/articles`。本地封面使用 `/demo/文件名.svg`，文件名只用小写英文字母、数字和短横线。相册与个人介绍分别在 `gallery.json` 和 `about.json`。

切到 Notion 后，在自己的四个库管理内容。项目封面使用 Content 的 CoverImage，旅程封面使用 Journey 的 CoverImageUrl。仅修改本地演示数据不会更新已经复制的 Notion 页面。网站首页标题和站点名仍在配置文件中。

## 预览

运行 `npm run dev`，检查中英文首页、长标题、无封面条目和窄屏菜单。使用 Tab 检查焦点，确认手机目录能跳到正确的小节。更换主题不需要改动内容契约、数据库字段或发布脚本。
