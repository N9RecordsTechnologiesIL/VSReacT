'use client'

import { CopyButton } from '../CopyButton'
import { useId, useState } from 'react'
import styles from './docs.module.css'

const MANAGERS = ['bun', 'npm', 'yarn', 'pnpm'] as const
type Manager = (typeof MANAGERS)[number]

/** Package-manager tabs, the way every real docs site shows an install. */
export function PmTabs({ commands }: { commands: Record<Manager, string> }) {
  const id = useId()
  const [active, setActive] = useState<Manager>('bun')

  return (
    <div className={styles.tabs}>
      <div className={styles.tabRow}>
        <div role="tablist" aria-label="Package manager">
        {MANAGERS.map((m) => (
          <button
            key={m}
            role="tab"
            id={id + m}
            aria-controls={id}
            tabIndex={active === m ? 0 : -1}
            onKeyDown={(event) => {
              const i = MANAGERS.indexOf(m)
              const next = event.key === 'Home' ? 0 : event.key === 'End' ? MANAGERS.length - 1
                : event.key === 'ArrowRight' ? (i + 1) % MANAGERS.length
                : event.key === 'ArrowLeft' ? (i + MANAGERS.length - 1) % MANAGERS.length : -1
              if (next < 0) return
              event.preventDefault()
              setActive(MANAGERS[next])
              document.getElementById(id + MANAGERS[next])?.focus()
            }}
            aria-selected={active === m}
            className={active === m ? styles.tabOn : undefined}
            onClick={() => setActive(m)}
          >
            {m}
          </button>
        ))}
        </div>
        <CopyButton text={commands[active]} label="install command" />
      </div>
      <pre id={id} role="tabpanel" aria-labelledby={id + active} tabIndex={0}>
        <code>{commands[active]}</code>
      </pre>
    </div>
  )
}
