# Driftfolio Web Template

[预览 Notion 模板](https://yeagerzhao.notion.site/driftfolio-cms) · [English](README.en.md) · [连接 Notion](docs/deployment.md) · [更换主题](docs/customization.md) · [MIT](LICENSE)

Coastline 提供全屏分层插画、透明导航、纸张质感、双栏阅读与时间轴。用 Notion 管理文章、项目、旅程和个人介绍。一个 Next.js 应用提供中英文页面、文章目录、项目搜索和按月浏览的影像馆。

![Coastline · 海岸灯塔](docs/media/coast.png)

## 选择起点

| 目标 | 入口 | 需要准备 |
| --- | --- | --- |
| 先看看 Coastline | [![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FYeagerZhao%2Fdriftfolio-Web-Template) | 无需 Notion 密钥 |
| 发布自己的内容 | [![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FYeagerZhao%2Fdriftfolio-Web-Template&env=CONTENT_SOURCE,NOTION_API_KEY,NOTION_CMS_PARENT_PAGE_ID&envDefaults=%7B%22CONTENT_SOURCE%22%3A%22notion%22%7D&envLink=https%3A%2F%2Fgithub.com%2FYeagerZhao%2Fdriftfolio-Web-Template%2Fblob%2Fmain%2Fdocs%2Fdeployment.md) | 自己的 Notion 连接和副本链接 |

## 从 Notion 到 Vercel

1. 打开 [driftfolio-cms 公开预览](https://yeagerzhao.notion.site/driftfolio-cms)，点击右上角的双页图标「复制」，登录后选择自己的工作区。[核对副本中的四个库](docs/deployment.md#准备工作区)。也可以在空白页运行 `npm run template:notion -- --apply`，自动生成入门指南、四库、11 个编辑视图、33 条示例和配图。
2. 创建只读 Notion 内部连接。在副本父页的「••• → 连接」添加它，复制**自己副本的页面链接**。
3. 点击第二个部署按钮，创建自己的代码仓库。在 Vercel 填入 `NOTION_API_KEY` 和 `NOTION_CMS_PARENT_PAGE_ID`，确认 `CONTENT_SOURCE=notion`。
4. 点击 Deploy。构建自动识别 Content、Journey、JourneyPhoto 和 About，检查字段与相册关联。Vercel 自动提供生产域名。
5. 编辑一篇文章并勾选 Published。站点按缓存策略更新，可以[主动刷新](docs/publishing.md)。

只将连接密钥保存在 Vercel 的服务端变量或本机 `.env.local`。无需向公众开放自己的 Notion 副本。

## 本地运行

使用 Node.js 24 和 npm。

```sh
npm ci
npm run dev
```

访问 [中文首页](http://localhost:3000/zh) 或 [English](http://localhost:3000/en)。默认 demo 模式不访问 Notion。进入 notion 模式后，配置或读取错误会明确报错。

## 从哪里修改

| 路径 | 内容 |
| --- | --- |
| `src/config/site.ts` | 站点名称、首页文案、作者、社交链接 |
| `src/ui/tokens.css`、`src/ui/styles/coast.css` | 字体、配色、透明导航和布局 |
| `public/coast.svg`、`public/demo` | 原创插画和图库 |
| `examples/demo` | 五篇双语指南、海岛航线图、三组相册与作者示例 |
| `tools/notion` | 模板结构、只读检查和初始化命令 |

文章和项目按标题、摘要和标签搜索。旅程支持月份定位、分页与查看器。普通图片链接填写宽高即可，OSS、Markdown 发布工具和 Codex 都是可选项。

## 进一步阅读

[部署步骤](docs/deployment.md) · [四库字段](docs/notion.md) · [自定义](docs/customization.md) · [更新内容](docs/publishing.md) · [架构](docs/architecture.md) · [核心同步](docs/upstream.md) · [发行](docs/release.md)

代码、原创示例文字和插画采用 [MIT 许可](LICENSE)。字体与第三方依赖遵循[各自的许可](THIRD_PARTY_NOTICES.md)。
