"use client"

/** Light or dark: a class on `<html>`, remembered in localStorage (read before first paint by the layout). On a page
 *  sent without JavaScript (the docs), the layout's inline script does what the onClick does (`#theme-toggle`). */
export function ThemeToggle({ label }: { label: string }) {
  return (
    <button
      type="button"
      id="theme-toggle"
      aria-label={label}
      title={label}
      className="rounded-md p-2 transition-colors hover:text-surface-foreground"
      onClick={() => {
        const dark = document.documentElement.classList.toggle("dark")
        localStorage.setItem("theme", dark ? "dark" : "light")
      }}
    >
      <svg className="h-4 w-4 dark:hidden" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401"></path>
      </svg>
      <svg className="hidden h-4 w-4 dark:block" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="4"></circle>
        <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"></path>
      </svg>
    </button>
  )
}
