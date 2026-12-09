# lite.spunto.net

Spunto Lite's own website: the product page and the user documentation, in English and French.
A [Spunto Boiler](https://boiler.spunto.net) app (Hono, React Server Components, Vite) drawn with
`@spunto/design-system` (its `/marketing` and `/brand` entries) and Tailwind, **exported to static
files** (`boiler({ export })`): every page as HTML plus its RSC payload, so links navigate without
reloading the document. Published on GitHub Pages by `.github/workflows/site.yml` on every merge to
`main` that touches `site/`.

```bash
cd site
npm install
npm run dev        # http://localhost:4321 (Vite, hot reload)
npm run build      # → dist/static: what GitHub Pages serves (and dist/client, dist/rsc, dist/ssr)
npm run preview    # dist/static as GitHub Pages serves it, on http://localhost:4322
npm run typecheck
npm test           # the home's words in both languages, its figures sourced (src/home/check.ts)
```

## Where things are

| What | Where |
|---|---|
| Routes: pages, `/api/` (Scalar), `/latest.json`, `/openapi.json`, sitemap, 404 | `src/app.tsx` |
| `<head>` (title, description, canonical, hreflang, Open Graph) | `src/Layout.tsx` |
| Header and footer of every page (the design system's `SiteHeader` / `SiteFooter`) | `src/components/SiteChrome.tsx` |
| Home page | `src/pages/HomePage.tsx` (JSX, the blocks of `@spunto/design-system/marketing`) — its words in `src/home/copy.ts`, its figures in `src/home/facts.ts` |
| Docs pages | `src/content/docs/en/*.md`, `src/content/docs/fr/*.md` — same file name in both |
| Changelog (`/changelog/`, linked from the nav and the footer) | `src/content/docs/{en,fr}/changelog.md` — one `## YYYY-MM-DD` per week, its headline in bold right under it; drawn by `src/pages/ChangelogPage.tsx`, not part of the docs' sidebar (`/docs/changelog/` redirects to it) |
| Docs sidebar | each page's frontmatter: `group` (`start`, `use`, `agents`, `operate`) and `order` |
| Markdown → HTML (GFM, smart quotes, heading ids, Shiki light + dark) | `src/lib/docs.ts` |
| UI strings | `src/lib/i18n.ts` |
| Prose styles | `src/styles/global.css` |
| `robots.txt`, `CNAME`, favicon, `og.png` | `public/` |

Server components by default: the markdown and its highlighting are rendered at build time and never
reach the browser, and so are the home's blocks. Client islands: the home's 3D diorama
(`src/components/Diorama.tsx`), the install command's copy button, the header's scroll behaviour (inside the
design system's `SiteHeader`) and the theme toggle (`src/components/ThemeToggle.tsx`).

## Addresses and the export

- A page's address ends with `/` (`/docs/installation/`, `/fr/`): the export writes it as
  `docs/installation/index.html`, which GitHub Pages serves there, redirecting `/docs/installation`
  to it — the same URLs as before. Write internal links with the `/` (`hrefOf`, `lhref`); links in
  the markdown and the home get it added (`src/lib/links.ts`).
- The export renders every route without a parameter, follows the links of each page and adds the
  docs pages (`paths` in `vite.config.ts`). A link to a page that answers 404 **fails the build**.
- `/api`, `/openapi.json` and `/latest.json` are not pages of the layout: they are in
  `boiler({ reload })`, so a link to one loads it for real.
- `404.html` is the app's not-found page; GitHub Pages serves it for any address it doesn't have.
- Absolute URLs (canonical, hreflang, sitemap) come from `SITE_URL` (`src/lib/site.ts`): the export
  renders at `http://localhost`.

## The home page

The home (`/` and `/fr/`) is a page in JSX, `src/pages/HomePage.tsx`, composed of the blocks of
`@spunto/design-system/marketing` (`Hero`, `Band`, `SectionHeading`, `AccessBadge`, `FeatureGrid`, `ChatThread`,
`CopyCommand`, `Compare`, `Faq`, `CtaBand`). Two things still come from `@spunto/brand-kit`: the hero's 3D diorama
(`/three`, the scene harvested from this site's first hero) and the other Spunto products of the « Same universe »
band (`/products`: their names, words and colours).

- **Words**: `src/home/copy.ts`, every text `{ en, fr }`. Write internal links without `/fr` and without the
  trailing `/` (`/docs/installation`): the page adds both.
- **Figures**: `src/home/facts.ts`, each written whole with its source (`{ id, value: {en, fr}, label: {en, fr},
  source }`); the page prints a figure only through `fact(id)`. A digit in a text of `copy.ts` must be a fact's
  value — or sit in a block that prints its own source (the comparison, `vs.source`).

`src/home/check.ts` holds that: every text in both languages, every figure sourced, links that are paths or https.
`npm test` runs it (`src/home/home.test.ts`), and so does `npm run build` (`vite.config.ts`): an error fails the
build — the CI's too (`site.yml`); `npm run dev` prints it as a warning.

## Writing docs

- The docs are for **people running Lite**, not for its contributors: the internal design notes
  stay in `../docs/` (in French). A doc page states what the product does today; when behaviour
  changes in a PR, the page that describes it changes in the same PR.
- Every page exists in both languages. English links are `/docs/<slug>`, French ones
  `/fr/docs/<slug>`.
- The frontmatter (`title`, `description`, `group`, `order`) is checked by `src/lib/docs.ts`: a page
  that doesn't hold stops the build.
- Dashboard labels stay in English in both languages (`**Settings → SSH keys**`): that is what the
  reader sees on screen.
