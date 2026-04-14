# Personal Blog

A simple, fast personal blog that you write in Markdown and publish as a static website.

## Quick start

```bash
npm install
npm run dev
```

Then open `http://localhost:4321`.

## Writing posts

Create Markdown files in `content/posts/`:

- **frontmatter**: `title`, `date` (YYYY-MM-DD), optional `description`, optional `tags`
- **filename**: becomes the URL slug (e.g. `my-first-post.md` → `/posts/my-first-post/`)

Example:

```md
---
title: My first post
date: 2026-04-14
description: What I learned today.
tags: [learning, life]
---

Hello world.
```

## Build & preview

```bash
npm run build
npm run serve
```

The static site is generated into `dist/`.

## Publish to GitHub Pages (GitHub.io)

This repo includes a workflow that deploys `dist/` to GitHub Pages on every push to `main`.

### Option A: User/Org site (`https://USERNAME.github.io/`)

- **Repo name**: `USERNAME.github.io`
- In `site.config.json` set:
  - `url`: `https://USERNAME.github.io`
  - `basePath`: `""`

### Option B: Project site (`https://USERNAME.github.io/REPO/`)

- Any repo name is fine (for example `blog`)
- In `site.config.json` set:
  - `url`: `https://USERNAME.github.io/REPO`
  - `basePath`: `"/REPO"`

### Enable Pages

On GitHub: **Repo → Settings → Pages**

- **Build and deployment**: “GitHub Actions”


