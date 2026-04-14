import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';

export const ROOT = new URL('../', import.meta.url);
export const CONTENT_DIR = new URL('../content/posts/', import.meta.url);
export const STATIC_DIR = new URL('../static/', import.meta.url);
export const DIST_DIR = new URL('../dist/', import.meta.url);
export const TEMPLATES_DIR = new URL('../templates/', import.meta.url);

export function toPosixPath(p) {
  return p.split(path.sep).join('/');
}

export function slugifyFilename(filename) {
  return filename.replace(/\.md$/i, '').trim();
}

export function escapeHtml(s) {
  return String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function stripHtml(html) {
  return String(html)
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function ensureDir(url) {
  await mkdir(url, { recursive: true });
}

export async function listMarkdownPosts() {
  let names;
  try {
    names = await readdir(CONTENT_DIR);
  } catch {
    return [];
  }
  const md = names.filter((n) => n.toLowerCase().endsWith('.md'));
  md.sort((a, b) => a.localeCompare(b));
  return md;
}

export async function readUtf8(url) {
  return await readFile(url, 'utf8');
}

export async function writeUtf8(url, contents) {
  await ensureDir(new URL('./', url));
  await writeFile(url, contents, 'utf8');
}

export async function fileExists(url) {
  try {
    await stat(url);
    return true;
  } catch {
    return false;
  }
}

export function formatDateISO(d) {
  // d must be a Date in UTC or local; we render YYYY-MM-DD from UTC.
  const yyyy = String(d.getUTCFullYear());
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function formatDateLong(d) {
  return new Intl.DateTimeFormat('en', {
    year: 'numeric',
    month: 'long',
    day: '2-digit',
    timeZone: 'UTC'
  }).format(d);
}

export function normalizeTags(tags) {
  if (!tags) return [];
  if (Array.isArray(tags)) return tags.map(String).map((t) => t.trim()).filter(Boolean);
  if (typeof tags === 'string') {
    return tags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
  }
  return [];
}

export function tagToSlug(tag) {
  return String(tag)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export function stableEtag(input) {
  return createHash('sha256').update(input).digest('hex').slice(0, 16);
}

