# DTrace · 技术笔记

个人技术博客，用 [Astro](https://astro.build) 静态生成，托管在 Cloudflare Pages。

## 本地开发

```powershell
npm install
npm run dev        # http://localhost:4321
npm run build      # 输出到 dist/
npm run preview    # 预览构建产物
```

Node 版本要求 ≥ 18（本机是 v24）。如果 npm 安装慢，可以临时换镜像：

```powershell
npm install --registry=https://registry.npmmirror.com
```

## 写一篇新文章

在 `src/content/posts/` 下新建 `YYYY-MM-DD-slug.md`：

```md
---
title: "标题"
description: "一两句话的摘要，会出现在列表页和 meta description 里"
descriptionEn: "Optional English summary shown under the title."  # 可选
pubDate: 2026-12-09
tags: ["数据仓库", "DuckDB"]
draft: false
---

正文（Markdown）。代码块用 ``` 包裹，支持语法高亮。
```

文件名就是 URL：`src/content/posts/2026-12-09-duckdb-warehouse.md` → `/posts/2026-12-09-duckdb-warehouse/`。

## 部署到 Cloudflare Pages

1. 把本仓库推到 GitHub（`DTrace0920/blog`，Public）。
2. 打开 <https://dash.cloudflare.com> → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**，选中 `blog`。
3. 构建设置：
   - Framework preset：**Astro**
   - Build command：`npm run build`
   - Build output directory：`dist`
   - 环境变量：`NODE_VERSION = 20`
4. 保存并部署，得到 `https://<project>.pages.dev`。
5. **重要**：把 `astro.config.mjs` 里的 `site` 和本文件里的地址改成你的真实域名，再推一次——否则 sitemap 和 RSS 里的链接是错的。

绑定自定义域名：Pages 项目 → **Custom domains** → 添加域名，按提示改 DNS（CNAME 到 `<project>.pages.dev`）。

## 目录结构

```
src/
  content/posts/      文章（Markdown）
  layouts/Base.astro  页面骨架（head / 导航 / 主题切换 / 页脚）
  pages/
    index.astro       文章列表
    posts/[...slug]   文章页
    about.astro       关于
    rss.xml.js        RSS
    404.astro
  styles/global.css   全部样式（含深色模式）
public/               favicon 等静态资源
```

## 一点约定

- 不往仓库里放密钥、cookie、真实聊天记录、`state/` 之类的东西。
- 示例数据先脱敏（路径、账号、token 换成占位符）再写进文章。
