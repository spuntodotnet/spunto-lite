/**
 * A link written in a page or in the home (`/docs/projects`, `/fr/docs/secrets#rotation`, `/api`) to the address the
 * site serves: pages end with `/` — GitHub Pages serves a folder's index.html there, and redirects the bare path —,
 * files (`/openapi.json`) don't.
 */
export function pageHref(href: string): string {
  const url = /^(\/[^?#]*)(.*)$/.exec(href)
  if (!url || url[1]!.endsWith("/") || /\.[a-z0-9]+$/i.test(url[1]!)) return href
  return `${url[1]}/${url[2]}`
}
