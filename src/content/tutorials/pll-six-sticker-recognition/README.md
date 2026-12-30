# PLL 六格观察法编辑指南

在 [zh-CN](./zh-CN/) 修改中文，在 [en](./en/) 修改英文。两个目录的文件用途相同，修改一份不会自动翻译另一份。

| 要改的内容 | 中文 | 英文 |
| --- | --- | --- |
| 文章开头、学习建议、H 图例前后的正文 | [article.md](./zh-CN/article.md) | [article.md](./en/article.md) |
| 章节标题、图例标题、各类图案的介绍 | [guide.json](./zh-CN/guide.json) | [guide.json](./en/guide.json) |
| 特征名称、特征图解说明、搜索别名 | [features.json](./zh-CN/features.json) | [features.json](./en/features.json) |
| 各公式的情形说明、分类表识别依据、放大图说明 | [cases.json](./zh-CN/cases.json) | [cases.json](./en/cases.json) |
| 与其他公式的区别 | [comparisons.json](./zh-CN/comparisons.json) | [comparisons.json](./en/comparisons.json) |
| 目录、搜索、筛选、表头、按钮、情形标题 | [ui.json](./zh-CN/ui.json) | [ui.json](./en/ui.json) |
| 教程标题、封面下的简介、主页面搜索标题和摘要 | [metadata.json](./zh-CN/metadata.json) | [metadata.json](./en/metadata.json) |
| 21 个公式详情页的搜索标题和摘要 | [seo.json](./zh-CN/seo.json) | [seo.json](./en/seo.json) |
| 教程封面 | [cover.png](./zh-CN/cover.png) | [cover.png](./en/cover.png) |

## 修改一条情形说明

在对应语言的 `cases.json` 搜索 `"pll-h"` 或 `"pll-ua"`。每个公式下的六字母编码对应一张图，初始排列与详情页的情形顺序一致。请保留编码和字段名，只修改右侧文字。

- `detail` 显示在公式详情页的六格图下。主文的 H 图例也读取 H 的第一条 `detail`。
- `table` 显示在分类表的「识别依据」列，省略时沿用 `detail`。
- `enlarged` 显示在放大图下，省略时沿用 `detail`。
- `comparisons.json` 中的 `heading` 是比较提示，`rows` 中每个「公式名-六格编码」对应一行说明。同一组对比会出现在相关公式的多个页面。

## 编辑时需要保留的标记

- `article.md` 第一段位于文章标题下，与封面下的 `metadata.json` 中的 `description` 分开维护。保留 `<!-- introduction -->` 和 `<!-- example -->`，分别标记正文开始和 H 图例的位置。
- JSON 文案用双引号包围，换行写成 `\n`。保留 `{name}`、`{n}`、`{pattern}` 等占位符。
- 在说明中直接写特征名称即可匹配已有标签。改名后也要检查引用该名称的正文和对比说明。搜索别名写在 `aliases` 中。
- 根目录的 `metadata.json` 管理教程编号、路径和语言入口。日常编辑请使用语言目录内的同名文件。

本地预览可打开[中文教程](http://localhost:3000/articles/pll-six-sticker-recognition)或[英文教程](http://localhost:3000/en/articles/pll-six-sticker-recognition)。
