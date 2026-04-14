import matter from 'gray-matter';
import MarkdownIt from 'markdown-it';
import anchor from 'markdown-it-anchor';
import sanitizeHtml from 'sanitize-html';
import { cp, readdir, rm } from 'node:fs/promises';
import path from 'node:path';
import {
  CONTENT_DIR,
  ROOT,
  DIST_DIR,
  STATIC_DIR,
  TEMPLATES_DIR,
  escapeHtml,
  fileExists,
  formatDateISO,
  formatDateLong,
  listMarkdownPosts,
  normalizeTags,
  readUtf8,
  slugifyFilename,
  stripHtml,
  tagToSlug,
  toPosixPath,
  writeUtf8
} from './lib.mjs';

const DEFAULT_SITE = {
  title: 'My Daily Learning Blog',
  description: "Notes and lessons from my everyday life — what I'm learning, building, and thinking about.",
  author: 'Your Name',
  url: 'http://localhost:4321',
  basePath: ''
};

const SITE = await (async () => {
  try {
    const cfgUrl = new URL('site.config.json', ROOT);
    if (!(await fileExists(cfgUrl))) return DEFAULT_SITE;
    const parsed = JSON.parse(await readUtf8(cfgUrl));
    return {
      ...DEFAULT_SITE,
      ...parsed
    };
  } catch {
    return DEFAULT_SITE;
  }
})();

function normalizeBasePath(input) {
  const s = String(input || '').trim();
  if (!s) return '';
  if (s === '/') return '';
  return `/${s.replace(/^\/+|\/+$/g, '')}`;
}

const BASE_PATH = normalizeBasePath(SITE.basePath);

const md = new MarkdownIt({
  html: false,
  linkify: true,
  typographer: true
}).use(anchor, {
  permalink: anchor.permalink.ariaHidden({
    placement: 'before',
    symbol: '#',
    class: 'anchor'
  })
});

function sanitizeArticleHtml(html) {
  return sanitizeHtml(html, {
    allowedTags: sanitizeHtml.defaults.allowedTags.concat([
      'img',
      'h1',
      'h2',
      'h3',
      'h4',
      'h5',
      'h6',
      'figure',
      'figcaption',
      'pre',
      'code'
    ]),
    allowedAttributes: {
      a: ['href', 'name', 'target', 'rel'],
      img: ['src', 'alt', 'title', 'loading', 'width', 'height'],
      '*': ['id', 'class', 'aria-hidden']
    },
    allowedSchemes: ['http', 'https', 'mailto'],
    allowProtocolRelative: false
  });
}

function parseDate(input, fallback) {
  if (!input) return fallback;
  const d = new Date(`${input}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return fallback;
  return d;
}

function renderTemplate(tpl, vars) {
  let out = tpl;
  for (const [k, v] of Object.entries(vars)) {
    out = out.replaceAll(`{{${k}}}`, String(v));
  }
  return out;
}

function withBase(pathname) {
  const p = pathname.startsWith('/') ? pathname : `/${pathname}`;
  return `${BASE_PATH}${p}`;
}

function absoluteUrl(pathname) {
  return new URL(withBase(pathname).replace(/^\//, ''), `${SITE.url.replace(/\/$/, '')}/`).toString();
}

function postUrl(slug) {
  return withBase(`/posts/${slug}/`);
}

function tagUrl(tag) {
  return withBase(`/tags/${tagToSlug(tag)}/`);
}

async function copyStatic() {
  if (await fileExists(STATIC_DIR)) {
    await cp(STATIC_DIR, DIST_DIR, { recursive: true });
  }
}

async function readTemplates() {
  const base = await readUtf8(new URL('base.html', TEMPLATES_DIR));
  const post = await readUtf8(new URL('post.html', TEMPLATES_DIR));
  const index = await readUtf8(new URL('index.html', TEMPLATES_DIR));
  const tag = await readUtf8(new URL('tag.html', TEMPLATES_DIR));
  const about = await readUtf8(new URL('about.html', TEMPLATES_DIR));
  const notFound = await readUtf8(new URL('404.html', TEMPLATES_DIR));
  return { base, post, index, tag, about, notFound };
}

function renderLayout(baseTpl, { title, description, canonical, content }) {
  return renderTemplate(baseTpl, {
    site_title: escapeHtml(SITE.title),
    site_description: escapeHtml(SITE.description),
    page_title: escapeHtml(title ? `${title} · ${SITE.title}` : SITE.title),
    page_description: escapeHtml(description || SITE.description),
    canonical: escapeHtml(canonical || SITE.url),
    base: BASE_PATH,
    content
  });
}

async function loadPosts() {
  const names = await listMarkdownPosts();
  const now = new Date();
  const posts = [];

  for (const name of names) {
    const slug = slugifyFilename(name);
    const raw = await readUtf8(new URL(name, CONTENT_DIR));
    const parsed = matter(raw);
    const title = String(parsed.data.title || slug);
    const date = parseDate(parsed.data.date, now);
    const description = parsed.data.description ? String(parsed.data.description) : '';
    const tags = normalizeTags(parsed.data.tags);
    const htmlRaw = md.render(parsed.content);
    const html = sanitizeArticleHtml(htmlRaw);
    const excerpt =
      description ||
      stripHtml(html)
        .slice(0, 180)
        .replace(/\s+\S*$/, '')
        .trim();

    posts.push({
      slug,
      title,
      date,
      dateISO: formatDateISO(date),
      dateLong: formatDateLong(date),
      description,
      tags,
      excerpt,
      html,
      url: postUrl(slug)
    });
  }

  posts.sort((a, b) => b.date.getTime() - a.date.getTime());
  return posts;
}

function renderPostCard(p) {
  const tagsHtml = p.tags
    .map((t) => `<a class="tag" href="${tagUrl(t)}">${escapeHtml(t)}</a>`)
    .join('');

  return `
    <article class="post-card">
      <h2 class="post-card__title"><a href="${p.url}">${escapeHtml(p.title)}</a></h2>
      <div class="post-card__meta">
        <time datetime="${escapeHtml(p.dateISO)}">${escapeHtml(p.dateLong)}</time>
      </div>
      ${p.excerpt ? `<p class="post-card__excerpt">${escapeHtml(p.excerpt)}…</p>` : ''}
      ${tagsHtml ? `<div class="tags">${tagsHtml}</div>` : ''}
    </article>
  `.trim();
}

async function writeIndexPage(templates, posts) {
  const cards = posts.map(renderPostCard).join('\n');
  const body = renderTemplate(templates.index, {
    intro_title: escapeHtml(SITE.title),
    intro_description: escapeHtml(SITE.description),
    posts: cards || '<p>No posts yet. Add one in <code>content/posts/</code>.</p>'
  });

  const html = renderLayout(templates.base, {
    title: '',
    description: SITE.description,
    canonical: absoluteUrl('/'),
    content: body
  });
  await writeUtf8(new URL('index.html', DIST_DIR), html);
}

async function writeAboutPage(templates) {
  const body = renderTemplate(templates.about, {
    author: escapeHtml(SITE.author),
    site_title: escapeHtml(SITE.title)
  });
  const html = renderLayout(templates.base, {
    title: 'About',
    description: `About ${SITE.author}`,
    canonical: absoluteUrl('/about/'),
    content: body
  });
  await writeUtf8(new URL('about/index.html', DIST_DIR), html);
}

async function writePostPages(templates, posts) {
  for (const p of posts) {
    const tagsHtml = p.tags
      .map((t) => `<a class="tag" href="${tagUrl(t)}">${escapeHtml(t)}</a>`)
      .join('');

    const body = renderTemplate(templates.post, {
      title: escapeHtml(p.title),
      dateISO: escapeHtml(p.dateISO),
      dateLong: escapeHtml(p.dateLong),
      tags: tagsHtml ? `<div class="tags">${tagsHtml}</div>` : '',
      article: p.html
    });

    const html = renderLayout(templates.base, {
      title: p.title,
      description: p.description || p.excerpt,
      canonical: absoluteUrl(p.url),
      content: body
    });

    await writeUtf8(new URL(`posts/${p.slug}/index.html`, DIST_DIR), html);
  }
}

async function writeTagPages(templates, posts) {
  const byTag = new Map();
  for (const p of posts) {
    for (const t of p.tags) {
      const key = t.trim();
      if (!key) continue;
      const arr = byTag.get(key) || [];
      arr.push(p);
      byTag.set(key, arr);
    }
  }

  for (const [tag, tagPosts] of byTag.entries()) {
    const cards = tagPosts.map(renderPostCard).join('\n');
    const body = renderTemplate(templates.tag, {
      tag: escapeHtml(tag),
      posts: cards || '<p>No posts in this tag yet.</p>'
    });

    const html = renderLayout(templates.base, {
      title: `Tag: ${tag}`,
      description: `Posts tagged ${tag}`,
      canonical: absoluteUrl(tagUrl(tag)),
      content: body
    });
    await writeUtf8(new URL(`tags/${tagToSlug(tag)}/index.html`, DIST_DIR), html);
  }
}

async function writeRss(posts) {
  const items = posts
    .slice(0, 50)
    .map((p) => {
      const link = absoluteUrl(p.url);
      const desc = escapeHtml(p.description || p.excerpt);
      return `
        <item>
          <title>${escapeHtml(p.title)}</title>
          <link>${link}</link>
          <guid>${link}</guid>
          <pubDate>${new Date(`${p.dateISO}T00:00:00Z`).toUTCString()}</pubDate>
          <description>${desc}</description>
        </item>
      `.trim();
    })
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8" ?>
<rss version="2.0">
  <channel>
    <title>${escapeHtml(SITE.title)}</title>
    <link>${escapeHtml(SITE.url)}</link>
    <description>${escapeHtml(SITE.description)}</description>
    ${items}
  </channel>
</rss>
`;
  await writeUtf8(new URL('rss.xml', DIST_DIR), xml);
}

async function writeSitemap(posts, tagSlugs) {
  const urls = [
    { loc: absoluteUrl('/'), changefreq: 'weekly', priority: '1.0' },
    { loc: absoluteUrl('/about/'), changefreq: 'monthly', priority: '0.6' },
    { loc: absoluteUrl('/rss.xml'), changefreq: 'weekly', priority: '0.3' },
    ...posts.map((p) => ({
      loc: absoluteUrl(p.url),
      lastmod: p.dateISO,
      changefreq: 'monthly',
      priority: '0.7'
    })),
    ...tagSlugs.map((s) => ({
      loc: absoluteUrl(`/tags/${s}/`),
      changefreq: 'weekly',
      priority: '0.4'
    }))
  ];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map((u) => {
    const lastmod = u.lastmod ? `<lastmod>${escapeHtml(u.lastmod)}</lastmod>` : '';
    return `  <url>
    <loc>${escapeHtml(u.loc)}</loc>
    ${lastmod}
    <changefreq>${escapeHtml(u.changefreq)}</changefreq>
    <priority>${escapeHtml(u.priority)}</priority>
  </url>`;
  })
  .join('\n')}
</urlset>
`;
  await writeUtf8(new URL('sitemap.xml', DIST_DIR), xml);
}

async function write404(templates) {
  const html = renderLayout(templates.base, {
    title: 'Not Found',
    description: 'Page not found',
    canonical: absoluteUrl('/404.html'),
    content: templates.notFound
  });
  await writeUtf8(new URL('404.html', DIST_DIR), html);
}

async function writeNetlifyRedirects() {
  // Helpful default if you deploy to Netlify and want /posts/x to resolve to /posts/x/
  const redirects = `/* /index.html 200\n`;
  await writeUtf8(new URL('_redirects', DIST_DIR), redirects);
}

async function writeRobots() {
  const robots = `User-agent: *\nAllow: /\nSitemap: ${absoluteUrl('/sitemap.xml')}\n`;
  await writeUtf8(new URL('robots.txt', DIST_DIR), robots);
}

async function build() {
  await rm(DIST_DIR, { recursive: true, force: true });

  const templates = await readTemplates();
  const posts = await loadPosts();

  // Copy static assets (includes CSS).
  await copyStatic();

  await writeIndexPage(templates, posts);
  await writeAboutPage(templates);
  await writePostPages(templates, posts);
  await writeTagPages(templates, posts);
  await write404(templates);
  await writeRobots();
  await writeNetlifyRedirects();
  await writeRss(posts);

  const tagSlugs = Array.from(
    new Set(posts.flatMap((p) => p.tags.map((t) => tagToSlug(t))).filter(Boolean))
  ).sort();
  await writeSitemap(posts, tagSlugs);
}

await build();

