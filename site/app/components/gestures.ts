import type { Dispatch, SetStateAction } from 'react'
import { useCallback, useEffect, useRef, type KeyboardEvent, type PointerEvent } from 'react'

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v))

/**
 * Round a computed float before it becomes a DOM string (a style value or an
 * SVG coordinate). Math.sin/cos/exp are implementation-defined in their last
 * bits, so the server's V8 and the browser's can serialise the same expression
 * differently — which React reports as a hydration mismatch. Four decimals is
 * far finer than a pixel at any of these sizes.
 */
export const sf = (n: number) => Number(n.toFixed(4))

export function useDrag(onDelta: (dx: number, dy: number, el: HTMLDivElement) => void) {
  const start = useRef({ x: 0, y: 0 })

  const onPointerDown = useCallback((e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !e.isPrimary) return
    e.currentTarget.focus({ preventScroll: true })
    e.currentTarget.setPointerCapture(e.pointerId)
    start.current = { x: e.clientX, y: e.clientY }
  }, [])

  const onPointerMove = useCallback(
    (e: PointerEvent<HTMLDivElement>) => {
      if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
      const scale = e.shiftKey ? 0.1 : 1
      onDelta((e.clientX - start.current.x) * scale, (e.clientY - start.current.y) * scale, e.currentTarget)
      start.current = { x: e.clientX, y: e.clientY }
    },
    [onDelta],
  )

  const onPointerUp = useCallback((e: PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
  }, [])

  return { onPointerDown, onPointerMove, onPointerUp }
}

export type SharedValue<T> = [T, Dispatch<SetStateAction<T>>]
export type Position = { x: number; y: number }

export function useWheelStep(step: (delta: number) => void) {
  const handler = useRef(step)
  useEffect(() => {
    handler.current = step
  }, [step])
  return useCallback((target: HTMLElement | null) => {
    if (!target) return
    function wheel(event: WheelEvent) {
      if (document.activeElement !== target || event.ctrlKey || event.metaKey || !event.deltaY) return
      event.preventDefault()
      handler.current(-Math.sign(event.deltaY) * (event.shiftKey ? 0.1 : 1))
    }
    target.addEventListener('wheel', wheel, { passive: false })
    return () => target.removeEventListener('wheel', wheel)
  }, [])
}

export function useRange(
  label: string,
  value: number,
  change: (next: number) => void,
  reset: number,
  vertical = false,
  bpm = false,
) {
  const min = bpm ? 40 : 0
  const max = bpm ? 240 : 1
  const adjust = (n: number) => change(Math.max(min, Math.min(max, bpm ? Math.round(n) : sf(n))))
  const ref = useWheelStep((delta) => adjust(value + (bpm ? Math.sign(delta) : delta * 0.04)))
  return {
    ref,
    tabIndex: 0,
    role: bpm ? ('spinbutton' as const) : ('slider' as const),
    'aria-label': label,
    'aria-valuemin': min,
    'aria-valuemax': bpm ? max : 100,
    'aria-valuenow': bpm ? value : sf(value * 100),
    'aria-valuetext': bpm ? value + ' BPM' : sf(value * 100) + '%',
    'aria-orientation': vertical ? ('vertical' as const) : undefined,
    onDoubleClick: () => change(reset),
    onKeyDown(e: KeyboardEvent) {
      if (e.altKey || e.ctrlKey || e.metaKey) return
      const step = bpm ? 1 : e.shiftKey ? 0.001 : 0.01
      const page = bpm ? 10 : 0.1
      switch (e.key) {
        case 'ArrowUp':
        case 'ArrowRight':
          adjust(value + step)
          break
        case 'ArrowDown':
        case 'ArrowLeft':
          adjust(value - step)
          break
        case 'PageUp':
          adjust(value + page)
          break
        case 'PageDown':
          adjust(value - page)
          break
        case 'Home':
          adjust(min)
          break
        case 'End':
          adjust(max)
          break
        case '0':
        case 'Backspace':
          adjust(reset)
          break
        default:
          return
      }
      e.preventDefault()
    },
  }
}

export function padKeys(label: string, { x, y }: Position, change: (next: Position) => void) {
  const reset = () => change({ x: 0.5, y: 0.5 })
  return {
    role: 'slider' as const,
    tabIndex: 0,
    'aria-label': label,
    'aria-valuenow': sf(x * 100),
    'aria-valuetext': 'X ' + sf(x * 100) + '%, Y ' + sf(y * 100) + '%',
    onDoubleClick: reset,
    onKeyDown(e: KeyboardEvent) {
      if (e.altKey || e.ctrlKey || e.metaKey) return
      const step = e.shiftKey ? 0.001 : 0.01
      switch (e.key) {
        case 'ArrowUp':
          change({ x, y: clamp01(y + step) })
          break
        case 'ArrowDown':
          change({ x, y: clamp01(y - step) })
          break
        case 'ArrowRight':
          change({ x: clamp01(x + step), y })
          break
        case 'ArrowLeft':
          change({ x: clamp01(x - step), y })
          break
        case '0':
        case 'Backspace':
          reset()
          break
        default:
          return
      }
      e.preventDefault()
    },
  }
}
