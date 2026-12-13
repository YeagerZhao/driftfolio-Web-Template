# 可选发布工具

基础使用路径是在 Notion 里编辑四个库。运行网站不需要 Codex 或 OSS 写权限。

可选工具均可从普通终端运行：

- 检查：npm run check:notion -- --offline（本地查看规范）；不加 --offline 时只读检查自己的 Notion。
- 初始化：npm run setup:notion -- --plan；审阅计划后用 --apply，可加 --write-env 只填写本地空配置。
- 示例：npm run seed:notion -- --plan；确认自己的 CMS 后用 --apply --skip-gallery，或 --apply --site https://自己的域名。默认草稿；--published 仅影响新建示例，不改旧记录。
- Markdown：npm run publish:content -- --dir examples/publishing/hello-notion --dry-run。
- 刷新：npm run revalidate:site -- --site https://自己的域名 --paths /zh/blog,/en/blog。

文章默认发布三种分类由 src/shared/blog-categories.mjs 配置；直接 Notion 编辑的标签不受此限制。当前 Markdown CLI 要求中英文稿件和 manifest；直接 Notion 编辑可以只发布一种语言。

正文更新有三个模式：默认只创建、--overwrite 只更新属性、--replace-content 替换正文。默认重复创建会拒绝。正文替换先快照、追加并回读，再归档旧块；失败尝试恢复。快照及逐语言回执在 .local/ 下，不要提交到 Git。

恢复是单页面流程，不是中英文事务。一个语言成功后另一个可能失败；根据回执逐页确认。回读检查类型、文本、表格、URL 与子块，不宣称所有 Notion 富文本属性完全等价。若回执显示 recovery-required，保留快照并人工核对，不要删除失败证据或盲目重复覆盖。

远程正文图片与纯文字不需要 OSS。相对路径图片和本地 cover 使用可选 OSS 上传，凭据仅放本地。对象名含内容哈希，避免复用固定图片 URL 的长缓存。OSS_CONTENT_PREFIX 可修改，默认 content。

本发行物不提供相册覆盖发布和 About 批量重写命令。图库和 About 通过 Notion 编辑。

缓存刷新成功表示失效请求被接受，不代表全部页面预热或第三方 CDN 已清除。失败时使用回执：npm run revalidate:site -- --resume <receipt.json>；不会重新发布正文。
