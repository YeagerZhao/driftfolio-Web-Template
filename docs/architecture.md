# 架构

```mermaid
flowchart LR
  Editor[Notion 编辑] --> CMS[四个 Notion 数据源]
  CLI[可选 Markdown CLI] --> CMS
  CLI -.可选上传.-> Media[公开媒体]
  subgraph App[一个 Next.js 应用]
    Route[RSC 与路由] --> Facade[内容入口]
    Facade --> Adapter[Notion 或显式演示来源]
    Facade --- Contract[DTO 与 AST 校验]
    Route --> UI[中性 UI]
    HTTP[分页／代理／刷新] --> Facade
  end
  Adapter --> CMS
  Visitor[访客] --> Route
  Visitor --> HTTP
  Visitor --> Media
```

页面直接调用同进程内容函数，不通过 HTTP 请求自己。浏览器仅在分页、媒体信息和交互等场景访问 Route Handlers。

- src/config：公开站点信息的唯一入口。
- src/app：路由、metadata 和 HTTP 入口。
- src/server/notion：分页查询、字段映射、正文读取，只在服务端使用。
- src/server/content：内容 facade、AST 规范化、图库聚合。
- src/server/demo：显式演示 adapter；只读取 examples/demo。
- src/server/cache：查询缓存标签和失效。
- src/server/images：已发布资源资格检查与 Notion 临时图代理。
- packages/contracts：无 Next/React 运行依赖的 DTO/AST 及校验。
- src/ui：基础视图、样式、交互，不导入私密环境变量或 CMS SDK。
- tools/notion：schema、初始化、只读检查和示例。
- SKILLS：可选终端发布器与 Codex 调用说明。

CONTENT_SOURCE 默认为 demo。notion 模式要求全部 CMS 配置；演示选择不是失败回退。生产 Notion 媒体输入保持 HTTPS 约束；受控演示静态素材使用站内路径。

本工程没有引入多租户、OAuth 平台、后台编辑器、主题插件或存储插件框架。
