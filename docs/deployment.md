# 复制 Notion 模板并部署

[无密钥演示](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FYeagerZhao%2Fdriftfolio-Web-Template) · [连接自己的副本部署](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FYeagerZhao%2Fdriftfolio-Web-Template&env=CONTENT_SOURCE,NOTION_API_KEY,NOTION_CMS_PARENT_PAGE_ID&envDefaults=%7B%22CONTENT_SOURCE%22%3A%22notion%22%7D&envLink=https%3A%2F%2Fgithub.com%2FYeagerZhao%2Fdriftfolio-Web-Template%2Fblob%2Fmain%2Fdocs%2Fdeployment.md)

## 准备工作区

打开 [driftfolio-cms](https://yeagerzhao.notion.site/driftfolio-cms)，点击右上角的双页图标「复制」（Duplicate），登录 Notion 并选择自己的工作区。打开副本，确认下面四个库都是副本的直接子页面，保留英文库名。检查 JourneyPhoto 的 Journey 关联是否指向副本里的 Journey。

| 库 | 功能 | 完整演示记录数 |
| --- | --- | ---: |
| Content | 五篇双语入门文章和一个双语项目 | 12 |
| Journey | 三个月的双语相册 | 6 |
| JourneyPhoto | 关联中英文相册的图片 | 9 |
| About | 个人介绍、经历与亮点 | 6 |

### 直接生成完整模板

没有网页复制入口时，可以在自己的工作区生成带插画、入门指南、四库、11 个编辑视图和 33 条示例的完整副本。这个操作不会修改网页共享设置。

1. 在自己的私有区域创建一个全新空白页，授权一条可读、可插入和可更新内容的内部连接。
2. 安装 Node.js 24，下载仓库并在根目录运行 `npm ci`。复制 `.env.example` 为 `.env.local`。将该连接密钥填入 `NOTION_API_KEY`，把空白页链接填入 `NOTION_CMS_PARENT_PAGE_ID`。
3. 运行以下命令。第一行只显示计划，第二行在空白页下新建一页。程序拒绝非空父页，不会覆盖既有数据库。

```sh
npm run template:notion
npm run template:notion -- --apply
```

4. 记录命令输出的 **driftfolio-cms 新页面链接**。后续连接、部署都使用这个新链接，勿使用外层空白页。所有示例的 Published 已开启。操作中断时保留输出的页面地址，检查已经创建的库再决定是否从新空白页开始。

## 授权副本

1. 在 [Notion 连接管理](https://www.notion.so/my-integrations) 创建内部连接，选择副本所在工作区，为站点开启读取内容权限。
2. 在副本父页的「••• → 连接」添加该连接。确认四个子库都能读取。
3. 点击副本的「分享 → 复制链接」。保留副本私有，切勿填写原模板的公开链接、单篇文章或某个数据库视图地址。

## 部署网站

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FYeagerZhao%2Fdriftfolio-Web-Template&env=CONTENT_SOURCE,NOTION_API_KEY,NOTION_CMS_PARENT_PAGE_ID&envDefaults=%7B%22CONTENT_SOURCE%22%3A%22notion%22%7D&envLink=https%3A%2F%2Fgithub.com%2FYeagerZhao%2Fdriftfolio-Web-Template%2Fblob%2Fmain%2Fdocs%2Fdeployment.md)

登录 Vercel，选择个人 Git 账号和新仓库名，确认以下三项，点击 Deploy。

| 环境变量 | 填写内容 |
| --- | --- |
| `CONTENT_SOURCE` | 保持 `notion` |
| `NOTION_API_KEY` | 只读连接的密钥，不能添加 NEXT_PUBLIC_ 前缀 |
| `NOTION_CMS_PARENT_PAGE_ID` | 自己的副本父页链接，或 32 位页面 ID |

保留默认项目根目录及构建命令。构建识别四个数据源并检查字段和关联，全程只读。修改连接、移动数据库或改环境变量后重新部署。Vercel 默认使用生产域名，也可指定 `NEXT_PUBLIC_SITE_URL`。自托管正式版须显式填写完整站点地址。

在网站打开 /zh、/en 和旅程页，检查封面、相册和正文。编辑副本中的一篇文章，勾选 Published。缓存通常在约一小时后按访问重验证，也可[主动刷新](publishing.md)。

## 进阶用法：只初始化数据库结构

创建一个空白 Notion 页面，临时授权一条有读写能力的连接。安装 Node.js 24，在下载的工程根目录执行 `npm ci`。复制 `.env.example` 为 `.env.local`，填入此连接密钥和空白父页链接。保持四个手动 ID 为空。

```sh
npm run setup:notion
npm run setup:notion -- --apply --write-env
npm run check:notion
npm run seed:notion
```

前两步分别预览和创建四个库。需要演示数据时使用以下命令。它们会在自己的四库中写入示例。已存在的记录保持原样。去掉 `--published` 可新建为草稿。

```sh
npm run seed:notion -- --apply --published --site https://your-project.vercel.app
npm run check:notion
```

请将示例域名替换为第一枚按钮部署所得的真实 HTTPS 域名，以便加载静态插画。也可使用 `--skip-gallery` 代替 `--site`。这组命令只创建结构和数据。需要说明页、视图与配图时选择上面的完整模板命令。正式网站改用只读连接。

## 常见问题

- 出现 404 或找不到库时，检查连接、工作区和副本链接，再核对四个英文库名。
- 同名库、多个数据源或自定义库名可使用手动配置。清空父页变量，按 `.env.example` 填四个 data source ID。数据库容器 ID 无效。
- 部署显示演示内容时，检查 `CONTENT_SOURCE` 的生产环境值并重新部署。
- 自托管时使用 `npm run build` 与 `npm start`，部署命令包含数据源识别，请保留项目提供的构建脚本。
