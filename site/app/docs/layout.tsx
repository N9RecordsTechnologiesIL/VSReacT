import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import styles from './docs.module.css'
import { Sidebar } from './Sidebar'
import { Search } from './Search'
import { SiteHeader } from '../SiteHeader'

export const metadata: Metadata = {
  title: {
    default: 'Documentation — VSReacT',
    template: '%s — VSReacT Docs',
  },
  description:
    'The VSReacT manual: install the framework, build the example plugin, and learn the full JS and C++ API — components, styling, parameter binding, native messaging, hot reload.',
}

export default function DocsLayout({ children }: { children: ReactNode }) {
  return (
    <div className={styles.page}>
      <SiteHeader section="docs"><Search /></SiteHeader>
      <div className={styles.shell}>
        <Sidebar />
        <main id="content" className={styles.reading}>{children}</main>
      </div>
    </div>
  )
}
