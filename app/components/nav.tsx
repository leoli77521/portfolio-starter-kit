'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useLocale, useTranslations } from 'next-intl'
import { usePathname } from 'next/navigation'
import { ArrowUpRight, ChevronDown } from 'lucide-react'
import { localizePath, stripLocaleFromPath } from 'app/lib/i18n-paths'
import { LanguageSwitcher } from './language-switcher'
import { MobileMenu } from './mobile-menu'
import { Search } from './search'
import { ThemeToggle } from './theme-toggle'
import { categories, getCategorySlug } from './category-filter'

type NavItem = {
  href: string
  nameKey: string
  titleKey: string
}

const navItems: NavItem[] = [
  { href: '/', nameKey: 'Common.home', titleKey: 'Nav.homeTitle' },
  { href: '/blog', nameKey: 'Common.journal', titleKey: 'Nav.journalTitle' },
  { href: '/topics', nameKey: 'Common.topics', titleKey: 'Nav.topicsTitle' },
  { href: '/about', nameKey: 'Common.about', titleKey: 'Nav.aboutTitle' },
]

const exploreLinks: NavItem[] = [
  { href: '/categories', nameKey: 'Common.categories', titleKey: 'Nav.categoriesTitle' },
  { href: '/tags', nameKey: 'Common.tags', titleKey: 'Nav.tagsTitle' },
  { href: '/guides', nameKey: 'Common.guides', titleKey: 'Nav.guidesTitle' },
  { href: '/ai-coding-agents', nameKey: 'Common.aiAgents', titleKey: 'Nav.aiAgentsTitle' },
]

const focusTopics = categories
  .filter((category) => category.name !== 'All')
  .slice(0, 4)
  .map((category) => ({
    href: `/categories/${getCategorySlug(category.name)}`,
    name: category.name,
  }))

function isItemActive(pathname: string | null, href: string) {
  if (!pathname) return false
  const currentPath = stripLocaleFromPath(pathname).pathname
  const itemPath = stripLocaleFromPath(href).pathname
  if (itemPath === '/') return currentPath === '/'
  return currentPath === itemPath || currentPath.startsWith(`${itemPath}/`)
}

export function Navbar() {
  const pathname = usePathname()
  const locale = useLocale()
  const t = useTranslations()
  const hrefFor = (href: string) => localizePath(href, locale)
  const [exploreOpen, setExploreOpen] = useState(false)
  const exploreRef = useRef<HTMLDivElement>(null)
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const openExplore = () => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current)
      closeTimerRef.current = null
    }
    setExploreOpen(true)
  }

  const scheduleCloseExplore = () => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current)
    }
    closeTimerRef.current = setTimeout(() => {
      setExploreOpen(false)
    }, 150)
  }

  useEffect(() => {
    setExploreOpen(false)
  }, [pathname])

  useEffect(() => {
    if (!exploreOpen) return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setExploreOpen(false)
      }
    }

    const handlePointerDown = (event: MouseEvent) => {
      if (exploreRef.current && !exploreRef.current.contains(event.target as Node)) {
        setExploreOpen(false)
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    document.addEventListener('mousedown', handlePointerDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.removeEventListener('mousedown', handlePointerDown)
    }
  }, [exploreOpen])

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current)
      }
    }
  }, [])

  const exploreActive =
    isItemActive(pathname, '/categories') ||
    isItemActive(pathname, '/tags') ||
    isItemActive(pathname, '/guides') ||
    isItemActive(pathname, '/ai-coding-agents')

  return (
    <header className="sticky top-3 z-50 mb-12 md:mb-16">
      <div className="surface-panel px-4 py-3 lg:px-6">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
            <div className="flex items-center gap-4 lg:gap-8">
              <Link
                href={hrefFor('/')}
                className="group inline-flex items-center gap-3"
                title={t('Nav.homeTitle')}
                aria-label={t('Nav.homeTitle')}
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-900 text-sm font-bold text-indigo-400 shadow-sm theme-dark:bg-slate-100 theme-dark:text-indigo-700">
                  TL
                </span>
                <span className="hidden sm:block">
                  <span className="block text-sm font-semibold uppercase tracking-[0.24em] text-slate-500 theme-dark:text-slate-400">
                    ToLearn
                  </span>
                  <span className="block text-sm text-slate-700 transition-colors group-hover:text-slate-950 theme-dark:text-slate-300 theme-dark:group-hover:text-white">
                    {t('Common.siteTagline')}
                  </span>
                </span>
              </Link>

              <nav className="hidden items-center gap-1 lg:flex" aria-label="Main navigation">
                {navItems.map((item) => {
                  const active = isItemActive(pathname, item.href)

                  return (
                    <Link
                      key={item.href}
                      href={hrefFor(item.href)}
                      title={t(item.titleKey)}
                      aria-current={active ? 'page' : undefined}
                      className={`rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                        active
                          ? 'bg-slate-900 text-white theme-dark:bg-slate-100 theme-dark:text-slate-950'
                          : 'text-slate-600 hover:text-slate-950 theme-dark:text-slate-300 theme-dark:hover:text-white'
                      }`}
                    >
                      {t(item.nameKey)}
                    </Link>
                  )
                })}

                <div
                  ref={exploreRef}
                  className="relative"
                  onMouseEnter={openExplore}
                  onMouseLeave={scheduleCloseExplore}
                >
                  <button
                    type="button"
                    aria-expanded={exploreOpen}
                    aria-haspopup="true"
                    title={t('Nav.browseLibrary')}
                    onClick={() => setExploreOpen((prev) => !prev)}
                    className={`inline-flex items-center gap-1 rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                      isItemActive(pathname, '/categories') ||
                      isItemActive(pathname, '/tags') ||
                      isItemActive(pathname, '/guides') ||
                      isItemActive(pathname, '/ai-coding-agents')
                        ? 'bg-slate-900 text-white theme-dark:bg-slate-100 theme-dark:text-slate-950'
                        : 'text-slate-600 hover:text-slate-950 theme-dark:text-slate-300 theme-dark:hover:text-white'
                    }`}
                  >
                    {t('Nav.explore')}
                    <ChevronDown
                      className={`h-4 w-4 opacity-70 transition-transform duration-200 ${
                        exploreOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  <div
                    className={`absolute left-1/2 top-full z-50 w-[min(92vw,34rem)] -translate-x-1/2 pt-4 transition-all duration-200 ${
                      exploreOpen
                        ? 'pointer-events-auto visible translate-y-0 opacity-100'
                        : 'pointer-events-none invisible translate-y-2 opacity-0'
                    }`}
                  >
                    <div className="surface-panel p-4">
                      <div className="grid gap-4 md:grid-cols-[1.1fr_0.9fr]">
                        <div className="space-y-2">
                          <p className="section-kicker">{t('Nav.browseLibrary')}</p>
                          {exploreLinks.map((link) => (
                            <Link
                              key={link.href}
                              href={hrefFor(link.href)}
                              onClick={() => setExploreOpen(false)}
                              className="surface-card block px-4 py-4"
                            >
                              <div className="flex items-start justify-between gap-3">
                                <div>
                                  <div className="text-sm font-semibold text-slate-900 theme-dark:text-slate-100">
                                    {t(link.nameKey)}
                                  </div>
                                  <div className="mt-1 text-sm text-slate-600 theme-dark:text-slate-400">
                                    {t(link.titleKey)}
                                  </div>
                                </div>
                                <ArrowUpRight className="mt-0.5 h-4 w-4 text-slate-400" />
                              </div>
                            </Link>
                          ))}
                        </div>

                        <div className="surface-card px-4 py-4">
                          <p className="section-kicker">{t('Nav.focusTracks')}</p>
                          <div className="mt-4 space-y-3">
                            {focusTopics.map((topic) => (
                              <Link
                                key={topic.href}
                                href={hrefFor(topic.href)}
                                onClick={() => setExploreOpen(false)}
                                className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200/70 bg-slate-50/90 px-3 py-3 text-sm font-medium text-slate-700 transition-colors hover:border-indigo-300 hover:text-slate-950 theme-dark:border-slate-800 theme-dark:bg-slate-900 theme-dark:text-slate-300 theme-dark:hover:border-indigo-500/60 theme-dark:hover:text-white"
                              >
                                {topic.name}
                                <ArrowUpRight className="h-4 w-4 text-slate-400" />
                              </Link>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </nav>
            </div>

            <div className="flex items-center gap-2">
              <Link
                href={hrefFor('/#start-here')}
                className="hidden rounded-full border border-slate-200/80 px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:border-indigo-300 hover:text-slate-950 theme-dark:border-slate-800 theme-dark:text-slate-300 theme-dark:hover:border-indigo-500/60 theme-dark:hover:text-white xl:inline-flex"
              >
                {t('Nav.startHere')}
              </Link>
              <Search />
              <LanguageSwitcher />
              <ThemeToggle />
              <MobileMenu navItems={navItems} exploreLinks={exploreLinks} />
            </div>
          </div>
        </div>
    </header>
  )
}
