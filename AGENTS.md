# AGENTS.md

Terms used in the code and docs are defined in [GLOSSARY.md](./GLOSSARY.md).

## Website and SEO assets

`site/` is the website at https://mmvergara.github.io/easy-vial/: a short marketing home page (`site/index.html`) and a docs page (`site/docs/index.html`) for the details. Shared styles are in `site/style.css`. It is plain static HTML with no build step. `.github/workflows/pages.yml` publishes it to GitHub Pages whenever `site/` changes on `main`.

Each SEO asset is a picture or a copy of something else in the repo. When that source changes, the asset goes stale:

| Asset | Depends on |
| --- | --- |
| `site/og.png` (1200×630 social card) | Logo, tagline, the pad view of the app |
| Repo social preview (uploaded by hand in GitHub settings, 1280×640) | Logo, tagline, the pad view of the app |
| `site/img/app-960.webp`, `site/img/app-1600.webp`, `assets/screenshot.png` | The pad view of the app (header, pad, key panel, footer) |
| `site/img/import-800.webp`, `site/img/import-1280.webp` | The Import config dialog |
| `site/favicon.svg`, `site/img/logo.svg` | `assets/logo-mark.svg` (exact copies) |
| `site/favicon-32.png`, `site/apple-touch-icon.png` | `assets/app-icon.png` (resized to 32 and 180 px) |
| `site/index.html` copy, meta description, JSON-LD `featureList`; `site/llms.txt` | The feature list and limitations in README.md |
| `site/docs/index.html` | Install steps, script behavior (`daemon.rs`), import checks (`import.rs`), Config fields (`config.rs`), file paths |
| `site/sitemap.xml` `<lastmod>` | Any change to `site/index.html` |

### Rules

- **Logo changes: update every dependent asset without asking.** That covers the favicons, `site/img/logo.svg`, `site/og.png`, `assets/screenshot.png` and the app screenshots (the logo is in their header), and a new repo social preview saved to `~/Downloads/` for the user to upload.
- **Any other change an asset depends on: ask the user whether to regenerate it.** Examples: a UI change to the pad view or the Import dialog, a new tagline, a changed feature or limitation. Name the stale assets in the question. Don't regenerate them on your own, and don't leave them stale without saying so.
- Keep text that should agree in agreement: when a feature or limitation changes in README.md, check `site/index.html` (including the JSON-LD), `site/docs/index.html` and `site/llms.txt` too.
- Bump the matching `<lastmod>` in `site/sitemap.xml` whenever a page changes, and `dateModified` in the docs JSON-LD when the docs change.
- Keep the home page short; put details (tables, troubleshooting, reference) on the docs page and link to them.
- Screenshots and social images use demo data: a 3×3 pad with scripts under `/home/you/scripts`, and **no knobs**. Never use real paths or usernames.
- Keep the page fast: WebP for screenshots, `width`/`height` on every `<img>`, `loading="lazy"` below the fold, and only the two self-hosted fonts in `site/fonts/`.
- Keep the title under about 60 characters and the meta description under about 160, and keep exactly one `<h1>`. Don't add FAQPage or HowTo structured data: Google no longer shows rich results for either.

### Regenerating images

Screenshots come from headless Chrome rendering the real app UI with mock data, at 2× for the app shots:

```sh
google-chrome --headless=new --hide-scrollbars --window-size=1200,630 --screenshot=site/og.png file:///path/to/og.html
```

Convert app screenshots to WebP at 960 and 1600 px wide, and resize `assets/app-icon.png` for the PNG favicons (Pillow works for both).
