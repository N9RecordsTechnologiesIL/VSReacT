'use client'

import { useEffect, useRef, useState } from 'react'

export function CopyButton({ text, label = 'code' }: { text: string; label?: string }) {
  const [message, setMessage] = useState('Copy')
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => {
    setMessage('Copy')
    return () => window.clearTimeout(timer.current)
  }, [text])

  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setMessage('Copied')
    } catch {
      setMessage('Copy failed')
    }
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setMessage('Copy'), 2200)
  }

  return (
    <button type="button" className="copyButton" onClick={copy} aria-label={message === 'Copy' ? `Copy ${label}` : message}>
      <span role="status">{message}</span>
    </button>
  )
}
