// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// 部署到 Cloudflare Pages 后，把这里和 README 里的站点地址换成你的真实域名
export default defineConfig({
  site: 'https://dtrace-blog.pages.dev',
  trailingSlash: 'ignore',
  integrations: [sitemap()],
  markdown: {
    shikiConfig: {
      theme: 'github-dark',
      wrap: true,
    },
  },
});
