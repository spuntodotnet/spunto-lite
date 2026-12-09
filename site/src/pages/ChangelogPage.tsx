import { UI, type Locale } from "../lib/i18n"
import { changelogOf, renderMarkdown } from "../lib/docs"

// The changelog, a page of its own like spunto.net/changelog: newest first, one entry a week, its date on the left.
// Written in content/docs/<locale>/changelog.md, an entry per `## YYYY-MM-DD`, its headline in bold right under it.
export async function ChangelogPage({ locale }: { locale: Locale }) {
  const t = UI[locale]
  const { data, source } = changelogOf(locale)
  const body = source.replace(/^---\n[\s\S]*?\n---\n/, "")
  // [intro, date, entry, date, entry, …]
  const parts = body.split(/^## (\d{4}-\d{2}-\d{2})\s*$/m)
  const intro = await renderMarkdown(parts[0]!)
  const entries = await Promise.all(
    Array.from({ length: (parts.length - 1) / 2 }, async (_, i) => {
      const date = parts[1 + 2 * i]!
      const text = parts[2 + 2 * i]!
      // the headline: the entry's first paragraph, when it is bold and only bold
      const headline = /^\s*\*\*(.+?)\*\*\s*\n/.exec(text)
      return {
        date,
        headline: headline?.[1],
        html: await renderMarkdown(headline ? text.slice(headline[0].length) : text),
      }
    }),
  )
  const format = new Intl.DateTimeFormat(locale === "fr" ? "fr-FR" : "en-US", { dateStyle: "long", timeZone: "UTC" })
  return (
    <main className="mx-auto max-w-6xl px-5 pb-24 pt-28 md:px-10">
      <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-primary">{t.changelog}</p>
      <h1 className="mt-3 font-display text-4xl font-bold tracking-tight md:text-5xl">{t.changelogTitle}</h1>
      <p className="mt-4 max-w-[60ch] text-lg text-muted-foreground">{t.changelogLead}</p>
      <div className="prose mt-6 max-w-[72ch] text-muted-foreground" dangerouslySetInnerHTML={{ __html: intro }} />

      <div className="mt-14 border-t border-border">
        {entries.map((e) => (
          <section key={e.date} id={e.date} className="grid scroll-mt-24 gap-4 border-b border-border py-12 md:grid-cols-[13rem_minmax(0,1fr)] md:gap-10">
            <div>
              <a href={`#${e.date}`} className="md:sticky md:top-24 block font-mono text-xs uppercase tracking-[0.14em] text-muted-foreground hover:text-foreground">
                <time dateTime={e.date}>{format.format(new Date(`${e.date}T00:00:00Z`))}</time>
              </a>
            </div>
            <article className="min-w-0">
              {e.headline && <h2 className="font-display text-2xl font-bold tracking-tight" dangerouslySetInnerHTML={{ __html: escape(e.headline) }} />}
              <div className="prose mt-4 max-w-[72ch]" dangerouslySetInnerHTML={{ __html: e.html }} />
            </article>
          </section>
        ))}
      </div>
    </main>
  )
}

const escape = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
