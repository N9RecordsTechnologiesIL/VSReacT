import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { CopyButton } from '../CopyButton'
import { SiteHeader } from '../SiteHeader'
import { REPO } from '../variants/content'
import styles from './components.module.css'

interface Example {
  title: string
  description: string
  code: string
  docs: string
  preview: ReactNode
}

export interface Group {
  id: string
  label: string
  items: Example[]
}

export const GallerySettings = createContext({
  theme: '',
  paused: false,
  isolate: (_id: string, _target: HTMLElement) => {},
})

export function Variants({ children }: { children: ReactNode }) {
  return <div className={styles.variantRow}>{children}</div>
}

// Only mounted, visible previews need a clock. Keep ticks local to each strip.
export function usePreviewClock() {
  const { paused } = useContext(GallerySettings)
  const element = useRef<HTMLDivElement>(null)
  const [tick, setTick] = useState(0)
  useEffect(() => {
    if (paused || !element.current) return
    let timer: number | undefined
    const observer = new IntersectionObserver(([entry]) => {
      window.clearInterval(timer)
      if (entry.isIntersecting) timer = window.setInterval(() => setTick((t) => t + 3), 50)
    })
    observer.observe(element.current)
    return () => {
      observer.disconnect()
      window.clearInterval(timer)
    }
  }, [paused])
  return { element, tick }
}

const presets: Record<string, string> = {
  inst: 'instrument',
  metal: 'stealth',
  steel: 'steel',
  carbon: 'ember',
  std: 'standard',
  glass: 'ether',
  neon: 'neon',
  bp: 'blueprint',
}

function nativeExample(theme: string, code: string) {
  const name = presets[theme]
  if (!name) return code
  const api = new Set(['configureTheme', ...Array.from(code.matchAll(/<([A-Z]\w*)/g), (match) => match[1])])
  if (code.includes('render(')) api.add('render')
  if (code.includes('useRollingBuffer(')) api.add('useRollingBuffer')
  if (code.includes('formatPercent')) api.add('formatPercent')
  return (
    'import { ' + [...api].join(', ') + ' } from "@vsreact/core"\n' +
    'import { ' + name + ' } from "@vsreact/core/themes"\n\n' +
    'configureTheme({ preset: ' + name + ' });\n\n' +
    code
  )
}

export function Gallery({
  groups,
  themes,
  children,
}: {
  groups: Group[]
  themes: [string, string][]
  children: ReactNode
}) {
  const [category, setCategory] = useState('knobs')
  const [query, setQuery] = useState('')
  const [theme, setTheme] = useState('')
  const [paused, setPaused] = useState(false)
  const isolate = useCallback((id: string, target: HTMLElement) => {
    const family = target.closest('article')
    setTheme(id)
    requestAnimationFrame(() => {
      family?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
    })
  }, [])
  const search = useRef<HTMLInputElement>(null)
  const toolbar = useRef<HTMLDivElement>(null)
  const total = groups.reduce((count, group) => count + group.items.length, 0)
  const categories = [
    { id: 'all', label: 'All controls', count: total },
    ...groups.map(({ id, label, items }) => ({ id, label, count: items.length })),
  ]
  const term = query.trim().toLowerCase()
  const active = term ? 'all' : category
  const results = groups
    .filter(({ id }) => active === 'all' || id === active)
    .map(({ id, label, items }) => ({
      id,
      label,
      items: items.filter(({ title, description, code }) =>
        [label, title, description, code].join(' ').toLowerCase().includes(term),
      ),
    }))
    .filter(({ items }) => items.length)
  const count = results.reduce((n, group) => n + group.items.length, 0)

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const syncMotion = () => setPaused(media.matches)
    syncMotion()
    media.addEventListener('change', syncMotion)
    return () => media.removeEventListener('change', syncMotion)
  }, [])

  const categoryIds = categories.map(({ id }) => id).join('|')
  useEffect(() => {
    function syncHash() {
      const hash = window.location.hash.slice(1)
      setCategory(categoryIds.split('|').includes(hash) ? hash : 'knobs')
      setQuery('')
    }
    syncHash()
    window.addEventListener('hashchange', syncHash)
    return () => window.removeEventListener('hashchange', syncHash)
  }, [categoryIds])

  function choose(id: string) {
    setQuery('')
    setCategory(id)
    if (window.location.hash !== '#' + id) window.location.hash = id
    if ((toolbar.current?.getBoundingClientRect().top ?? 0) < 64) {
      toolbar.current?.scrollIntoView({ behavior: 'instant' })
    }
  }

  return (
    <div className={styles.page} data-paused={paused}>
      <SiteHeader section="components" />
      <main id="content">
        <header className={styles.hero}>
          <div>
            <h1>
              Component <span>library</span>
            </h1>
            <p>Try {total} native controls in eight themes. Isolate a theme to copy its SDK setup.</p>
          </div>
          <a
            className={styles.showcase}
            href={`${REPO}/releases/download/v0.0.35/VSReacT-Showcase-Windows-x64.zip`}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4" />
            </svg>
            <span>
              Download Showcase
              <small>Windows x64 · VST3 + standalone</small>
            </span>
          </a>
        </header>
        <div ref={toolbar} className={styles.tools}>
          <label className={styles.search}>
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden
            >
              <circle cx="10" cy="10" r="7" />
              <path d="M15 15l6 6" />
            </svg>
            <input
              ref={search}
              type="search"
              aria-label="Find a control"
              placeholder="Find a control…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <select
            className={styles.categories}
            aria-label="Category"
            value={active}
            onChange={(e) => choose(e.target.value)}
          >
            {categories.map(({ id, label }) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
          <select aria-label="Theme" value={theme} onChange={(e) => setTheme(e.target.value)}>
            <option value="">All themes</option>
            {themes.map(([id, label]) => (
              <option key={id} value={id}>
                {label[0] + label.slice(1).toLowerCase()}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setPaused(!paused)}
            aria-label={paused ? 'Play animations' : 'Pause animations'}
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden>
              <path d={paused ? 'M4 2L14 8L4 14Z' : 'M3 2H7V14H3ZM9 2H13V14H9Z'} />
            </svg>
            <span>{paused ? 'Play' : 'Pause'} motion</span>
          </button>
        </div>
        <div className={styles.shell}>
          <nav className={styles.side} aria-label="Component categories">
            {categories.map(({ id, label, count }) => (
              <a
                key={id}
                href={'#' + id}
                aria-label={label + ' (' + count + ')'}
                aria-current={id === active ? 'true' : undefined}
                onClick={(e) => {
                  if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return
                  e.preventDefault()
                  choose(id)
                }}
              >
                {label}
                <span>{count}</span>
              </a>
            ))}
          </nav>
          <div className={styles.content}>
            {term && (
              <div role="status" className={styles.results}>
                {count ? count + (count === 1 ? ' match' : ' matches') : 'No matching controls'}
                <button
                  type="button"
                  onClick={() => {
                    setQuery('')
                    search.current?.focus()
                  }}
                >
                  Clear search
                </button>
              </div>
            )}
            <GallerySettings.Provider value={{ theme, paused, isolate }}>
              {results.map(({ id, label, items }) => (
                <section key={id} aria-label={label} className={theme ? styles.singleTheme : undefined}>
                  {active === 'all' && <h2 className={styles.catTitle}>{label}</h2>}
                  {items.map(({ title, description, code: base, docs, preview }) => {
                    const code = nativeExample(theme, base)
                    return (
                      <article className={styles.family} key={title}>
                        <div className={styles.familyHead}>
                          {active === 'all' ? <h3>{title}</h3> : <h2>{title}</h2>}
                          <p>{description}</p>
                          <Link href={docs} aria-label={title + ' documentation'}>
                            Docs ↗
                          </Link>
                        </div>
                        {preview}
                        <div className={styles.familyMeta}>
                          <code>{code}</code>
                          <CopyButton text={code} label={title + ' example'} />
                        </div>
                      </article>
                    )
                  })}
                </section>
              ))}
            </GallerySettings.Provider>
          </div>
        </div>
        <footer className={styles.footer}>
          <div className={styles.footerRow}>
            <code>bun add @vsreact/core</code>
            <CopyButton text="bun add @vsreact/core" label="installation command" />
            <Link href="/docs/installation">Installation →</Link>
          </div>
        </footer>
        {children}
      </main>
    </div>
  )
}
