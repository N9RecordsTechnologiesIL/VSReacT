'use client'

// Docs search — a Ctrl+K quick-switcher over every page and section
// (titles, headings, keywords from nav.ts). Static-export friendly:
// the index ships with the bundle, no server needed.

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import styles from './docs.module.css'
import { DOCS, hrefFor } from './nav'

interface Result {
  href: string
  page: string
  group: string
  heading: string | null
  score: number
}

function buildResults(query: string): Result[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length === 0) return DOCS.slice(0, 6).map((page) => ({
    href: hrefFor(page), page: page.title, group: page.group, heading: null, score: 0,
  }))

  const results: Result[] = []

  for (const page of DOCS) {
    const title = page.title.toLowerCase()
    const group = page.group.toLowerCase()
    const keywords = page.keywords.toLowerCase()
    const base = hrefFor(page)

    const pageHaystack = `${title} ${group} ${keywords}`
    if (words.every((w) => pageHaystack.includes(w))) {
      const score =
        (words.every((w) => title.includes(w)) ? 6 : 0) +
        (words.some((w) => title.includes(w)) ? 2 : 0) +
        1
      results.push({ href: base, page: page.title, group: page.group, heading: null, score })
    }

    for (const [id, label] of page.headings) {
      const heading = label.toLowerCase()
      const direct = heading.split(' / ').some((part) => part === words.join('') || 'param' + part === words.join(''))
      const headingHaystack = `${heading} ${title} ${keywords}`
      if (!direct && (!words.every((w) => headingHaystack.includes(w)) || !words.some((w) => heading.includes(w)))) continue

      const score = direct ? 10 : words.every((w) => heading.includes(w)) ? 6 : 4
      results.push({
        href: `${base}#${id}`,
        page: page.title,
        group: page.group,
        heading: label,
        score,
      })
    }
  }

  return results.sort((a, b) => b.score - a.score).slice(0, 10)
}

export function Search() {
  const router = useRouter()
  const dialog = useRef<HTMLDialogElement>(null)
  const field = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState(0)
  const results = useMemo(() => buildResults(query), [query])

  function open() {
    dialog.current?.showModal()
    field.current?.focus()
  }

  function go(result: Result) {
    dialog.current?.close()
    router.push(result.href)
  }

  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (dialog.current?.open) dialog.current.close()
        else open()
      }
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [])

  useEffect(() => {
    if (dialog.current?.open)
      document.getElementById('doc-result-' + selected)?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
  }, [selected, query])

  return (
    <>
      <button
        aria-haspopup="dialog"
        type="button"
        className={styles.searchBtn}
        onClick={open}
        aria-label="Search the documentation (Ctrl+K)"
      >
        <svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true">
          <circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" strokeWidth="2.4" />
          <path d="M15.5 15.5 L21 21" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
        <span>SEARCH</span>
        <kbd>CTRL K</kbd>
      </button>

      <dialog
        className={styles.searchModal}
        ref={dialog}
        aria-label="Search the documentation"
        onClose={() => { setQuery(''); setSelected(0) }}
        onClick={(e) => { if (e.target === e.currentTarget) dialog.current?.close() }}
      >
        <div className={styles.searchBar}>
          <input
            ref={field}
            className={styles.searchInput}
            placeholder="Search pages and sections"
            aria-label="Search docs"
            role="combobox"
            aria-expanded="true"
            aria-controls="doc-results"
            aria-autocomplete="list"
            aria-activedescendant={results.length ? 'doc-result-' + selected : undefined}
            value={query}
            onChange={(e) => { setQuery(e.target.value); setSelected(0) }}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing || !results.length) return
              if (e.key === 'Enter') go(results[selected])
              else if (e.key === 'ArrowDown') setSelected((selected + 1) % results.length)
              else if (e.key === 'ArrowUp') setSelected((selected + results.length - 1) % results.length)
              else return
              e.preventDefault()
            }}
          />
          <button type="button" onClick={() => dialog.current?.close()}>Close</button>
        </div>
        <div className={styles.searchInfo} role="status">
          {query.trim() ? (results.length ? `${results.length} result${results.length === 1 ? '' : 's'}` : 'No matches. Try “knob” or “install”.') : 'Quick links'}
        </div>
        <div id="doc-results" role="listbox" aria-label="Matching pages" className={styles.searchList}>
          {results.map((result, i) => (
            <button key={result.href} type="button" role="option" id={'doc-result-' + i}
              aria-selected={i === selected} tabIndex={-1}
              className={`${styles.searchRow} ${i === selected ? styles.searchRowOn : ''}`}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => go(result)}>
              <span className={styles.searchGroup}>{result.group}</span>
              <span className={styles.searchTitle}>
                {result.page}
                {result.heading && <em> › {result.heading}</em>}
              </span>
              <span className={styles.searchEnter} aria-hidden="true">↵</span>
            </button>
          ))}
        </div>
        <p className={styles.searchEmpty}>↑ ↓ Navigate　 Enter Open　 Esc Close</p>
      </dialog>
    </>
  )
}
