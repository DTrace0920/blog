# DTrace · 技术笔记

个人技术博客，用 [Astro](https://astro.build) 静态生成，托管在 Cloudflare Workers（Static Assets）。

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

## 部署（Cloudflare Workers · Static Assets）

线上地址：<https://dtrace-blog.szq153775493.workers.dev>

1. 把本仓库推到 GitHub（`DTrace0920/blog`，Public）。
2. 打开 <https://dash.cloudflare.com> → **Workers & Pages** → **Create** → **Workers** → **Import a repository**（Workers Builds），选中 `blog`。
3. 构建设置：
   - Build command：`npm run build`
   - Deploy command：`npx wrangler deploy`，并在 `wrangler.toml` 里声明 `[assets] directory = "./dist"`；不想用 wrangler 就在 Workers 面板里把静态资源目录直接指到 `dist`
   - 环境变量：`NODE_VERSION = 20`
4. 首次部署后得到 `https://<worker-name>.<account>.workers.dev`。
5. 把 `astro.config.mjs` 的 `site` 改成真实域名并推一次，否则 sitemap / RSS 里的链接是错的。
6. 之后每次 push 到 `main` 都会自动重建（约 2 分钟）。

本机若直连 `github.com` 或 `*.workers.dev` 失败、而浏览器正常：系统代理在生效，但 curl/git 默认不走，需要 `HTTPS_PROXY=http://127.0.0.1:12000`。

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
