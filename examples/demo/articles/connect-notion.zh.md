# 连接自己的 Notion

本篇用于解释 CMS 的基础设置。演示站本身无需 Notion 凭据。

## 准备四个数据源

Content 管理文章和项目，Journey 管理相册与视频条目，JourneyPhoto 保存图片及相册关系，About 管理个人介绍与经历。不使用的库可以留空。

### 复制副本链接

复制完整模板，保留四个库的名称和父子结构。打开自己的副本，复制父页链接。构建将自动读取并核对四个数据源。

```text
CONTENT_SOURCE=notion
NOTION_API_KEY=<your-read-only-token>
NOTION_CMS_PARENT_PAGE_ID=<your-copy-url>
```

### 授权 Connection

创建自己的 Notion Connection，将自己的 CMS 页面授权给它。Token 只放在本机环境文件和部署平台设置中，不写进源代码。

## 检查字段与关系

先运行只读检查，确认字段类型和 JourneyPhoto 的 Journey 关系目标。不要仅根据库的名字判断设置正确。

- About 的 Period 使用日期，可带日期范围。
- 普通图库图片填写公开 URL、宽度、高度和替代文字。
- 同一内容类型、语言和 Slug 的组合应唯一。

### 初始化不是内容迁移

初始化工具用于创建缺失结构。它不应悄悄删除内容或更改已有字段类型；出现不兼容时先查看检查结果。

## 留空也可以开始

先只发布一篇文章，其他库保持空白。确认读取、正文和图片正常后，再逐步填充项目与旅程。
