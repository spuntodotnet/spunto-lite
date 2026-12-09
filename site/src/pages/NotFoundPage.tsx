import { Band, Cta, SectionHeading } from "@spunto/design-system/marketing"
import { lhref, UI } from "../lib/i18n"

// 404.html: GitHub Pages serves it, with a 404 status, for any address the site doesn't have, in either language — so
// both are on it, the French marked `lang="fr"`. Drawn with the design system's marketing blocks, like the home.
export function NotFoundPage() {
  return (
    <main>
      <Band surface="paper" size="lg" className="min-h-[60vh]">
        <SectionHeading
          as="h1"
          kicker="404"
          title="Page not found"
          lede={
            <>
              This page doesn’t exist, or not anymore. The {UI.en.docs.toLowerCase()} start here.
              <span lang="fr" className="mt-2 block">
                Cette page n’existe pas, ou plus. La doc commence ici.
              </span>
            </>
          }
          actions={
            <>
              <Cta href="/docs/" arrow>
                {UI.en.docs}
              </Cta>
              <Cta href={lhref("fr", "/docs/")} variant="ghost">
                <span lang="fr">Doc en français</span>
              </Cta>
              <Cta href="/" variant="link">
                {UI.en.home}
              </Cta>
            </>
          }
        />
      </Band>
    </main>
  )
}
