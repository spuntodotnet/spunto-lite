"use client"

import { useEffect, useState, type ReactNode } from "react"

/**
 * The fixed nav's bar: transparent over the home's dark band until the page scrolls, a blurred background
 * everywhere else. It stays mounted from page to page (client navigation): the home → docs switch updates it.
 */
export function NavHeader({ overDark, children }: { overDark: boolean; children: ReactNode }) {
  // at the top of a page, which is where a page is rendered and where a navigation lands
  const [scrolled, setScrolled] = useState(!overDark)
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20 || !overDark)
    onScroll()
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => window.removeEventListener("scroll", onScroll)
  }, [overDark])
  return (
    <header
      id="site-nav"
      data-over-dark={overDark ? "" : undefined}
      data-transparent={overDark ? "" : undefined}
      data-scrolled={scrolled ? "" : undefined}
      className="group/nav fixed inset-x-0 top-0 z-50 border-b border-transparent transition-colors duration-300 data-[scrolled]:border-border data-[scrolled]:bg-background/90 data-[scrolled]:backdrop-blur-md"
    >
      {children}
    </header>
  )
}

/** Light or dark: a class on `<html>`, remembered in localStorage (read before first paint by the layout). */
export function ThemeToggle({ label, className }: { label: string; className: string }) {
  return (
    <button
      type="button"
      id="theme-toggle"
      aria-label={label}
      title={label}
      className={className}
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
