# 版本验证

在 Node.js 24 环境执行以下命令。

```sh
npm ci
npm run check
npm run lint
npm run build
npm run verify:distribution -- --release
npm start -- --port 3109
```

另开终端执行 `npm run verify:smoke -- --site=http://127.0.0.1:3109`。脚本检查中英文栏目、文章锚点、相册分页与定位、静态资源、站点地图及刷新权限。

在 Notion 模式使用 `npm run check:notion` 单独检查副本的库结构和关联。演示构建不访问用户的 CMS。复制授权、Vercel 域名和真实内容更新需要在使用者的环境中确认。
