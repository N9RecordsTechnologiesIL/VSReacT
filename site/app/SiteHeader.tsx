import Link from 'next/link'
import type { ReactNode } from 'react'
import { GitHubIcon } from './GitHubIcon'
import { REPO } from './variants/content'
import { VERSION } from './version'
import styles from './SiteHeader.module.css'

export function SiteHeader({ section, children }: { section?: 'docs' | 'components'; children?: ReactNode }) {
  return (
    <header className={styles.header}>
      <a href="#content" className={styles.skip}>Skip to content</a>
      <div className={styles.inner}>
        <Link href="/" className={styles.mark} aria-label="VSReacT — home">
          <b>VS</b>
          <svg viewBox="0 0 100 100" className={styles.markAtom} aria-hidden="true">
            <ellipse cx="50" cy="50" rx="46" ry="17" />
            <ellipse cx="50" cy="50" rx="46" ry="17" transform="rotate(60 50 50)" />
            <ellipse cx="50" cy="50" rx="46" ry="17" transform="rotate(-60 50 50)" />
            <circle cx="50" cy="50" r="9" className={styles.markCore} />
          </svg>
          <b>T</b>
        </Link>
        <a className={styles.version} href={`${REPO}/releases`}>v{VERSION}</a>
        <nav aria-label="Main">
          <Link href="/docs" aria-current={section === 'docs' ? 'page' : undefined}>Docs</Link>
          <Link href="/components" aria-current={section === 'components' ? 'page' : undefined}>Components</Link>
          {children}
          <a className={styles.git} href={REPO} aria-label="VSReacT on GitHub">
            <GitHubIcon size={19} />
          </a>
        </nav>
      </div>
    </header>
  )
}
