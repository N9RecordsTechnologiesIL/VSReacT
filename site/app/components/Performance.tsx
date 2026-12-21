import { useId, useRef, useState, type PointerEvent, type KeyboardEvent } from 'react'
import { useDrag, useRange, clamp01, type SharedValue } from './gestures'
import { KnobTwin, SliderTwin, percent } from './Dials'
import { moveChoice } from './Actions'
import styles from './performance.module.css'

export function PianoTwin({ noteState: [note, setNote] }: { noteState: SharedValue<number | null> }) {
  const whites = [48, 50, 52, 53, 55, 57, 59, 60]
  const blacks: Array<[note: number, whitesLeft: number]> = [
    [49, 1],
    [51, 2],
    [54, 4],
    [56, 5],
    [58, 6],
  ]
  const [cursor, setCursor] = useState(48)
  const off = () => setNote(null)

  function playAt(e: PointerEvent<HTMLDivElement>) {
    const target = document.elementFromPoint(e.clientX, e.clientY)
    const pitch = target?.getAttribute('data-note')
    if (!pitch || !e.currentTarget.contains(target)) return off()
    setNote(Number(pitch))
    setCursor(Number(pitch))
  }

  function key(n: number) {
    const name = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'][n % 12]
    return {
      'data-note': n,
      role: 'button',
      tabIndex: n === cursor ? 0 : -1,
      'aria-label': name + (n === 60 ? '4' : '3'),
      'aria-pressed': note === n,
      className: note === n ? styles.pianoOn : '',
      onFocus: () => setCursor(n),
      onBlur: off,
      onKeyDown(e: KeyboardEvent<HTMLElement>) {
        if (e.ctrlKey || e.metaKey || e.altKey) return
        if (e.key === ' ' || e.key === 'Enter') setNote(n)
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          const next = n + (e.key === 'ArrowRight' ? 1 : -1)
          e.currentTarget.parentElement?.querySelector<HTMLElement>('[data-note="' + next + '"]')?.focus()
        } else return
        e.preventDefault()
      },
      onKeyUp(e: KeyboardEvent) {
        if (e.key === ' ' || e.key === 'Enter') off()
      },
    }
  }

  return (
    <div
      className={styles.piano}
      onPointerDown={(e) => {
        if (!e.isPrimary || e.button !== 0) return
        e.currentTarget.setPointerCapture(e.pointerId)
        playAt(e)
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) playAt(e)
      }}
      onLostPointerCapture={off}
      onPointerCancel={off}
      role="group"
      aria-label="Piano keyboard"
    >
      {whites.map((n) => (
        <b key={n} {...key(n)} />
      ))}
      {blacks.map(([n, i]) => (
        <s key={n} style={{ left: i * 12.5 + '%' }} {...key(n)} />
      ))}
      <em style={{ left: 0 }}>C3</em>
      <em style={{ left: '87.5%' }}>C4</em>
    </div>
  )
}

export const initialPattern = [
  [true, false, false, false, true, false, false, false],
  [false, false, true, false, false, false, true, false],
  [true, false, true, true, true, false, true, true],
]
export function SeqTwin({
  step,
  pads: [pattern, setPattern],
}: {
  step: number
  pads: SharedValue<boolean[][]>
}) {
  const labels = ['KICK', 'SNR', 'HAT']

  const [cursor, setCursor] = useState(0)
  const grid = useRef<HTMLDivElement>(null)

  function move(e: KeyboardEvent<HTMLElement>, r: number, c: number) {
    if (e.ctrlKey || e.altKey || e.metaKey) return
    switch (e.key) {
      case ' ':
      case 'Enter':
        if (!e.repeat) e.currentTarget.click()
        break
      case 'ArrowLeft':
        c--
        break
      case 'ArrowRight':
        c++
        break
      case 'ArrowUp':
        r--
        break
      case 'ArrowDown':
        r++
        break
      case 'Home':
        c = 0
        break
      case 'End':
        c = 7
        break
      default:
        return
    }
    e.preventDefault()
    if (pattern[r]?.[c] !== undefined) {
      grid.current?.querySelectorAll<HTMLElement>('[role="button"]')[r * 8 + c].focus()
    }
  }

  return (
    <div ref={grid} role="group" aria-label="Step sequencer" className={styles.seq}>
      <div className={styles.steps} aria-hidden>
        <i />
        {pattern[0].map((_, i) => (
          <span key={i} data-playing={i === step}>
            {i + 1}
          </span>
        ))}
      </div>
      {pattern.map((row, r) => (
        <div key={r} className={styles.seqRow}>
          <em>{labels[r]}</em>
          {row.map((on, s) => (
            <b
              key={s}
              role="button"
              tabIndex={cursor === r * 8 + s ? 0 : -1}
              onFocus={() => setCursor(r * 8 + s)}
              onKeyDown={(e) => move(e, r, s)}
              aria-pressed={on}
              className={[
                on ? styles.seqOn : '',
                s === step ? styles.seqPh : '',
                s % 4 === 0 ? styles.seqDown : '',
              ]
                .filter(Boolean)
                .join(' ')}
              onClick={() =>
                setPattern((p) => p.map((rw, ri) => (ri === r ? rw.map((c, si) => (si === s ? !c : c)) : rw)))
              }
              aria-label={`${labels[r]} step ${s + 1}`}
            />
          ))}
        </div>
      ))}
    </div>
  )
}

export function WheelsTwin({
  pitchState: [bend, setBend],
  modState: [mod, setMod],
}: {
  pitchState: SharedValue<number>
  modState: SharedValue<number>
}) {
  const [bending, setBending] = useState(false)
  const TRAVEL = 126 * 0.76

  const bendDrag = useDrag((_dx, dy) => setBend((b) => Math.max(-1, Math.min(1, b - dy / (TRAVEL / 2)))))
  const pitch = useRange('Pitch', (bend + 1) / 2, (v) => setBend(v * 2 - 1), 0.5, true)
  const modulation = useRange('Modulation', mod, setMod, 0.62, true)
  const release = () => {
    setBending(false)
    setBend(0)
  }
  const modDrag = useDrag((_dx, dy) => setMod((m) => clamp01(m - dy / TRAVEL)))

  return (
    <div className={styles.wheels}>
      <div className={styles.wheel}>
        <div
          {...bendDrag}
          {...pitch}
          ref={undefined}
          onBlur={release}
          onKeyUp={release}
          onLostPointerCapture={release}
          onPointerDown={(e) => {
            if (!e.isPrimary || e.button !== 0) return
            setBending(true)
            bendDrag.onPointerDown(e)
          }}
        >
          <u />
          <b className={bending ? '' : styles.wheelSnap} style={{ top: (1 - bend) * 38 + '%' }}>
            <i />
          </b>
        </div>
        <em>PITCH</em>
      </div>
      <div className={styles.wheel}>
        <div {...modDrag} {...modulation}>
          <b style={{ top: (1 - mod) * 76 + '%' }}>
            <i />
          </b>
        </div>
        <em>MOD</em>
      </div>
    </div>
  )
}

export function TabsTwin({ theme }: { theme: string }) {
  const [index, setIndex] = useState(0)
  const [values, setValues] = useState([0.66, 0.45, 0.3])
  const id = useId()
  return (
    <div className={styles.tabs}>
      <div role="tablist" aria-label="Instrument panels">
        {['MAIN', 'FX', 'MOD'].map((label, i) => (
          <button
            key={label}
            type="button"
            id={id + i}
            aria-controls={id}
            role="tab"
            aria-selected={index === i}
            onClick={() => setIndex(i)}
            onKeyDown={(e) => moveChoice(e, i, setIndex)}
            tabIndex={index === i ? 0 : -1}
          >
            {label}
          </button>
        ))}
      </div>
      <div role="tabpanel" aria-labelledby={id + index} id={id}>
        <SliderTwin
          theme={theme}
          label={['Cutoff', 'Reverb', 'Rate'][index]}
          value={values[index]}
          mini
          onChange={(v) => setValues((vals) => vals.map((prev, i) => (index === i ? v : prev)))}
        />
      </div>
    </div>
  )
}

export function DiscTwin({ theme }: { theme: string }) {
  const [index, setIndex] = useState(0)
  const [values, setValues] = useState([0.32, 0.74])
  const id = useId()
  return (
    <div className={styles.disc}>
      {['Advanced', 'Modulation'].map((label, i) => (
        <div key={label}>
          <button
            type="button"
            aria-expanded={index === i}
            aria-controls={id + i}
            onClick={() => setIndex(i === index ? -1 : i)}
          >
            {label}
            <svg viewBox="0 0 14 14" aria-hidden>
              <path d="M2 5l5 5 5-5" stroke="currentColor" fill="none" strokeWidth="1.6" />
            </svg>
          </button>
          <div hidden={index !== i} id={id + i}>
            <SliderTwin
              theme={theme}
              label={i ? 'Depth' : 'Drive'}
              value={values[i]}
              mini
              onChange={(v) => setValues((vals) => vals.map((prev, j) => (i === j ? v : prev)))}
            />
          </div>
        </div>
      ))}
    </div>
  )
}

export function GenericEditorTwin({
  theme,
  params,
}: {
  theme: string
  params: [string, number, (v: number) => void][]
}) {
  return (
    <div className={styles.editor}>
      <span>Parameters</span>
      <div>
        {params.map(([label, value, set], i) => (
          <div key={label}>
            <KnobTwin
              theme={theme}
              value={value}
              onChange={set}
              label={label}
              mini
              reset={[0.7, 0.6, 0.75][i]}
            />
            <b>{percent(value)}</b>
            <em>{label}</em>
          </div>
        ))}
      </div>
    </div>
  )
}
