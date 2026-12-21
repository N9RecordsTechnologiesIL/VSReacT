'use client'

import { Fragment, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import styles from './docs.module.css'
import { DOCS, hrefFor } from './nav'

const normalize = (path: string) => (path.endsWith('/') && path !== '/' ? path.slice(0, -1) : path)

export function Sidebar() {
  const pathname = normalize(usePathname() ?? '')
  const [expanded, setExpanded] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const nav = useRef<HTMLElement>(null)
  const current = DOCS.find((page) => hrefFor(page) === pathname)
  useEffect(() => {
    setExpanded(false)
    const active = nav.current?.querySelector<HTMLElement>('[aria-current]')
    if (active && nav.current && !trigger.current?.offsetWidth) {
      nav.current.scrollTop = active.offsetTop - nav.current.clientHeight / 2
    }
  }, [pathname])
  let lastGroup = ''

  return (
    <aside className={styles.index} onKeyDown={(event) => {
      if (event.key === 'Escape' && expanded) {
        setExpanded(false)
        trigger.current?.focus()
      }
    }}>
      <button className={styles.menuToggle} ref={trigger} type="button" aria-expanded={expanded}
        aria-controls="docs-pages" onClick={() => setExpanded(!expanded)}>
        <span>{expanded ? 'Close menu' : 'All docs'}</span>
        {current?.title}
      </button>
      <nav id="docs-pages" ref={nav} className={styles.side} data-open={expanded} aria-label="Documentation">
      {DOCS.map((page) => {
        const href = hrefFor(page)
        const heading =
          page.group !== lastGroup ? <span className={styles.sideGroup}>{page.group}</span> : null
        lastGroup = page.group

        // Fragment, not a display:contents wrapper: `contents` hides the div
        // from the box tree but not the DOM, so .sideGroup:first-child matched
        // inside every wrapper and every group heading lost its top margin.
        return (
          <Fragment key={href}>
            {heading}
            <Link
              href={href}
              onClick={() => setExpanded(false)}
              className={pathname === href ? styles.active : undefined}
              aria-current={pathname === href ? 'page' : undefined}
            >
              {page.title}
            </Link>
          </Fragment>
        )
      })}
        <a className={styles.support} href="mailto:vsreact-support@n9records.com">Email support</a>
      </nav>
    </aside>
  )
}
