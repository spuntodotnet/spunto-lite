import { REPO_URL, UI, type Locale } from "../lib/i18n"
import { GROUPS, docsFor, hrefOf, renderDoc, type Doc } from "../lib/docs"

// A docs page: the sidebar (a menu on small screens), the page, previous / next, and "On this page".
export async function DocPage({ locale, doc }: { locale: Locale; doc: Doc }) {
  const t = UI[locale]
  const pages = docsFor(locale)
  const index = pages.findIndex((p) => p.id === doc.id)
  const prev = pages[index - 1]
  const next = pages[index + 1]
  const { html, headings } = await renderDoc(doc)
  const toc = headings.filter((h) => h.depth === 2 || h.depth === 3)
  const editUrl = `${REPO_URL}/edit/main/site/src/content/docs/${doc.id}.md`
  return (
    <div className="mx-auto max-w-7xl px-5 pt-16 md:px-10">
      <div className="grid gap-10 lg:grid-cols-[15rem_minmax(0,1fr)] xl:grid-cols-[15rem_minmax(0,1fr)_13rem]">
        {/* ── Sidebar ─────────────────────────────────────────── */}
        <aside className="lg:sticky lg:top-16 lg:h-[calc(100vh-4rem)] lg:overflow-y-auto lg:py-10">
          {/* keyed by page: a navigation lands with the menu closed, as a page load would */}
          <details key={doc.id} className="group lg:hidden mt-6 rounded-md border border-border">
            <summary className="cursor-pointer list-none px-4 py-3 text-sm font-medium">
              {t.menu} <span className="text-muted-foreground">· {doc.data.title}</span>
            </summary>
            <div className="border-t border-border px-4 py-3">
              <nav>
                {GROUPS.map((g) => (
                  <div key={g} className="mb-4">
                    <p className="mb-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{t.groups[g]}</p>
                    {pages
                      .filter((p) => p.data.group === g)
                      .map((p) => (
                        <a
                          key={p.id}
                          href={hrefOf(locale, p.slug)}
                          className={`block py-1 text-sm ${p.id === doc.id ? "text-primary font-medium" : "text-foreground/80"}`}
                        >
                          {p.data.title}
                        </a>
                      ))}
                  </div>
                ))}
              </nav>
            </div>
          </details>
          <nav className="hidden lg:block">
            {GROUPS.map((g) => (
              <div key={g} className="mb-7">
                <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{t.groups[g]}</p>
                <ul className="border-l border-border">
                  {pages
                    .filter((p) => p.data.group === g)
                    .map((p) => (
                      <li key={p.id}>
                        <a
                          href={hrefOf(locale, p.slug)}
                          aria-current={p.id === doc.id ? "page" : undefined}
                          className={`-ml-px block border-l py-1.5 pl-4 text-sm transition-colors ${
                            p.id === doc.id
                              ? "border-primary font-medium text-primary"
                              : "border-transparent text-muted-foreground hover:border-foreground/30 hover:text-foreground"
                          }`}
                        >
                          {p.data.title}
                        </a>
                      </li>
                    ))}
                </ul>
              </div>
            ))}
          </nav>
        </aside>

        {/* ── Page ────────────────────────────────────────────── */}
        <main className="min-w-0 pb-24 pt-6 lg:pt-10">
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-primary">{t.groups[doc.data.group]}</p>
          {/* the markdown, rendered on the server (lib/docs.ts), right under the article like its title: the prose's
              spacing (`.prose > * + *`) holds between them */}
          <article
            className="prose mt-3 max-w-[72ch]"
            dangerouslySetInnerHTML={{
              __html: `<h1>${escape(doc.data.title)}</h1><p class="!mt-4 text-lg !text-muted-foreground">${escape(doc.data.description)}</p>${html}`,
            }}
          />

          <div className="mt-16 max-w-[72ch] border-t border-border pt-6">
            <div className="grid gap-3 sm:grid-cols-2">
              {prev ? (
                <a href={hrefOf(locale, prev.slug)} className="rounded-md border border-border p-4 transition-colors hover:border-primary/40">
                  <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">← {t.previous}</p>
                  <p className="mt-1 text-sm font-medium">{prev.data.title}</p>
                </a>
              ) : (
                <span />
              )}
              {next && (
                <a href={hrefOf(locale, next.slug)} className="rounded-md border border-border p-4 text-right transition-colors hover:border-primary/40">
                  <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">{t.next} →</p>
                  <p className="mt-1 text-sm font-medium">{next.data.title}</p>
                </a>
              )}
            </div>
            <a href={editUrl} className="mt-6 inline-block text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
              {t.edit}
            </a>
          </div>
        </main>

        {/* ── On this page ────────────────────────────────────── */}
        <aside className="hidden xl:block xl:sticky xl:top-16 xl:h-[calc(100vh-4rem)] xl:overflow-y-auto xl:py-10">
          {toc.length > 0 && (
            <>
              <p className="mb-3 font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{t.onThisPage}</p>
              <ul className="space-y-1.5 text-[13px]">
                {toc.map((h) => (
                  <li key={h.slug} className={h.depth === 3 ? "pl-3" : undefined}>
                    <a href={`#${h.slug}`} className="text-muted-foreground transition-colors hover:text-foreground">
                      {h.text}
                    </a>
                  </li>
                ))}
              </ul>
            </>
          )}
        </aside>
      </div>
    </div>
  )
}

const escape = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
