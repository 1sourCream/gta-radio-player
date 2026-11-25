import { existsSync, statSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { defineConfig, type Plugin } from 'vite';
import { allPages, guideHtml, pageFor, type Page } from './src/seo/guide';
import { SITE, SITE_NAME, routeFromPath } from './src/seo/routes';

// One app, many URLs: the home page, one page per game and one per station (src/seo). Each URL
// gets its own HTML file with its own title, description, canonical URL, link preview,
// structured data and station guide, so the text crawlers read is in the HTML itself and every
// game and station can rank for its own searches. The build also writes sitemap.xml and 404.html.

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function head(p: Page): string {
  const url = `${SITE}${p.path}`;
  const ld = { '@context': 'https://schema.org', '@graph': p.jsonLd };
  return [
    `<title>${esc(p.title)}</title>`,
    `<meta name="description" content="${esc(p.description)}" />`,
    `<link rel="canonical" href="${url}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="${SITE_NAME}" />`,
    `<meta property="og:title" content="${esc(p.title)}" />`,
    `<meta property="og:description" content="${esc(p.description)}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:image" content="${SITE}/brand/og.png" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:alt" content="${SITE_NAME}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:creator" content="@0xshrikar" />`,
    `<meta name="twitter:title" content="${esc(p.title)}" />`,
    `<meta name="twitter:description" content="${esc(p.description)}" />`,
    `<meta name="twitter:image" content="${SITE}/brand/og.png" />`,
    // "<" never appears raw inside the script, so text can't end it early.
    `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`,
  ].join('\n    ');
}

const HEAD = /<!--seo:head-->[\s\S]*?<!--\/seo:head-->/;
const GUIDE = /<!--seo:guide-->[\s\S]*?<!--\/seo:guide-->/;

function render(html: string, path: string): string {
  const route = routeFromPath(path);
  const p = pageFor(route);
  return html
    .replace(HEAD, () => `<!--seo:head-->\n    ${head(p)}\n    <!--/seo:head-->`)
    .replace(GUIDE, () => `<!--seo:guide-->${guideHtml(p, route)}<!--/seo:guide-->`);
}

const sitemap = (pages: Page[], day: string): string =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages
    .map((p) => `  <url><loc>${SITE}${p.path}</loc><lastmod>${day}</lastmod></url>`)
    .join('\n')}\n</urlset>\n`;

const notFound = (pages: Page[]): string => {
  const games = pages.filter((p) => /^\/[a-z0-9-]+-radio-stations\/$/.test(p.path));
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex" />
<title>Page not found · ${SITE_NAME}</title>
<link rel="icon" href="/favicon.ico" sizes="48x48" />
<style>
  html { background: #000; color: #f2f2f2; font: 16px/1.6 ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif; }
  body { max-width: 560px; margin: 12vh auto; padding: 0 24px; }
  h1 { font-size: 22px; margin: 0 0 8px; }
  p { color: #aaa; margin: 0 0 20px; }
  a { color: #fff; }
  ul { list-style: none; padding: 0; columns: 2; }
  li { margin: 0 0 6px; }
</style>
</head>
<body>
<h1>Page not found</h1>
<p>This page doesn't exist. Pick a game instead, or go to <a href="/">all GTA radio stations</a>.</p>
<ul>${games.map((p) => `<li><a href="${p.path}">${esc(p.h1)}</a></li>`).join('')}</ul>
</body>
</html>
`;
};

const seo = (): Plugin => ({
  name: 'seo',
  // After Vite has written index.html with its hashed asset links.
  enforce: 'post',
  // Dev server: whatever URL was asked for gets that page's head and guide.
  transformIndexHtml(html, ctx) {
    return render(html, ctx.originalUrl?.split('?')[0] ?? '/');
  },
  generateBundle(_, bundle) {
    const index = bundle['index.html'];
    if (!index || index.type !== 'asset') return;
    const html = String(index.source);
    const pages = allPages();
    for (const p of pages) {
      if (p.path === '/') {
        index.source = render(html, '/');
        continue;
      }
      this.emitFile({ type: 'asset', fileName: `${p.path.slice(1)}index.html`, source: render(html, p.path) });
    }
    this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: sitemap(pages, new Date().toISOString().slice(0, 10)) });
    this.emitFile({ type: 'asset', fileName: '404.html', source: notFound(pages) });
  },
});

// A missing audio file must answer 404, as on a static host. Without this the dev and preview
// servers answer unknown paths with index.html (status 200), which hides where a file is missing.
function audio404(root: string) {
  const base = resolve(root, 'audio');
  return (req: IncomingMessage, res: ServerResponse, next: () => void): void => {
    const path = (req.url ?? '').split(/[?#]/)[0];
    if (!path.startsWith('/audio/')) return next();
    let file: string;
    try {
      file = resolve(base, decodeURIComponent(path.slice('/audio/'.length)));
    } catch {
      file = '';
    }
    if (file.startsWith(base + sep) && existsSync(file) && statSync(file).isFile()) return next();
    res.statusCode = 404;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.end('Audio file not found. See the README for where to put the files.\n');
  };
}

const audioNotFound = (): Plugin => ({
  name: 'audio-not-found',
  configureServer(server) {
    server.middlewares.use(audio404(server.config.publicDir));
  },
  configurePreviewServer(server) {
    server.middlewares.use(audio404(resolve(server.config.root, server.config.build.outDir)));
  },
});

export default defineConfig({ plugins: [seo(), audioNotFound()] });
