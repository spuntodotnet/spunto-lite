// Structured data (JSON-LD) of the public pages: Spunto, the organisation, on every page; on the home, Spunto Lite as a
// `SoftwareApplication` and its questions as a `FAQPage`. Built from the words the page prints (home/copy.ts,
// home/facts.ts), so what a search engine reads is what a reader sees — src/seo.test.ts checks it on the export.

import { HOME } from "../home/copy.ts"
import type { Locale } from "./i18n.ts"
import { OG_IMAGE } from "./og.ts"
import { SITE_URL } from "./site.ts"

const ORG_ID = "https://spunto.net/#organization"

export const ORGANIZATION = {
  "@type": "Organization",
  "@id": ORG_ID,
  name: "Spunto",
  url: "https://spunto.net",
  logo: `${SITE_URL}/favicon.svg`,
  sameAs: ["https://github.com/spuntodotnet"],
}

/** The `@graph` of a page. */
export function jsonLd(locale: Locale, { home }: { home: boolean }) {
  const graph: object[] = [ORGANIZATION]
  if (home) {
    const url = `${SITE_URL}${locale === "fr" ? "/fr/" : "/"}`
    graph.push(
      {
        "@type": "SoftwareApplication",
        "@id": `${SITE_URL}/#software`,
        name: "Spunto Lite",
        url,
        description: HOME.hero.lede[locale],
        applicationCategory: "DeveloperApplication",
        operatingSystem: "Docker",
        // the home says « Free, MIT » (the comparison) and « MIT » (facts.ts)
        offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" },
        license: "https://opensource.org/license/mit",
        softwareHelp: { "@type": "WebPage", url: `${SITE_URL}${locale === "fr" ? "/fr" : ""}/docs/` },
        codeRepository: "https://github.com/spuntodotnet/spunto-lite",
        image: `${SITE_URL}${OG_IMAGE[locale].path}`,
        inLanguage: locale,
        publisher: { "@id": ORG_ID },
      },
      {
        "@type": "FAQPage",
        "@id": `${url}#fine-print`,
        inLanguage: locale,
        mainEntity: HOME.faq.items.map((item) => ({
          "@type": "Question",
          name: item.q[locale],
          acceptedAnswer: { "@type": "Answer", text: item.a[locale] },
        })),
      },
    )
  }
  return { "@context": "https://schema.org", "@graph": graph }
}

/** As the content of a `<script type="application/ld+json">`: no `<` that could close it. */
export function jsonLdScript(data: object): string {
  return JSON.stringify(data).replaceAll("<", "\\u003c")
}
