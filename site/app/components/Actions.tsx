import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { asset, physical } from './Dials'
import { useDrag, useRange } from './gestures'
import s from './actions.module.css'

export function ToggleTwin({
  theme,
  on,
  onChange,
}: {
  theme: string
  on: boolean
  onChange: (on: boolean) => void
}) {
  const hardware = physical(theme)
  return (
    <button
      type="button"
      className={s.toggle}
      aria-pressed={on}
      aria-label="Bypass"
      onClick={() => onChange(!on)}
    >
      <span className={s.switchLegend}>
        <i className={s.led} data-lit={on} />
        Bypass
      </span>
      <span className={s.throw}>
        <span data-active={!on}>Off</span>
        {hardware ? (
          <span className={s.mechanism}>
            {[0, 1].map((state) => (
              <i
                key={state}
                data-shown={state === Number(on)}
                style={{ backgroundImage: asset('switch-' + theme + '-' + state) }}
              />
            ))}
          </span>
        ) : (
          <span className={s.track}>
            <i />
          </span>
        )}
        <span data-active={on}>On</span>
      </span>
    </button>
  )
}

type BoolChange = (next: boolean) => void
export function CheckboxTwin({
  oversample,
  setOversample,
  dither,
  setDither,
}: {
  oversample: boolean
  setOversample: BoolChange
  dither: boolean
  setDither: BoolChange
}) {
  function check(label: string, selected: boolean, set: BoolChange) {
    return (
      <label>
        <input type="checkbox" checked={selected} onChange={(e) => set(e.target.checked)} />
        <span>
          <svg viewBox="0 0 20 20" aria-hidden>
            <path
              d="M4 10l4 4 8-9"
              stroke="currentColor"
              strokeWidth="2.7"
              fill="none"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          </svg>
        </span>
        {label}
      </label>
    )
  }
  return (
    <div className={s.checks}>
      {check('Oversample', oversample, setOversample)}
      {check('Dither', dither, setDither)}
    </div>
  )
}

type Choice = { index: number; onChange: (value: number) => void }
export function moveChoice(
  e: KeyboardEvent<HTMLButtonElement>,
  index: number,
  select: (value: number) => void,
) {
  if (e.ctrlKey || e.altKey || e.metaKey) return
  const keys = e.currentTarget.parentElement?.querySelectorAll('button')
  if (!keys) return
  const n = keys.length
  let next = index
  switch (e.key) {
    case 'ArrowRight':
    case 'ArrowDown':
      next = (index + 1) % n
      break
    case 'ArrowLeft':
    case 'ArrowUp':
      next = (index + n - 1) % n
      break
    case 'Home':
      next = 0
      break
    case 'End':
      next = n - 1
      break
    default:
      return
  }
  e.preventDefault()
  select(next)
  keys[next].focus({ preventScroll: true })
}

export function RadioTwin({ index, onChange }: Choice) {
  return (
    <div className={s.options} role="radiogroup" aria-label="Oversampling rate">
      {['OFF', '2X', '4X'].map((opt, i) => (
        <button
          key={opt}
          type="button"
          role="radio"
          aria-checked={index === i}
          tabIndex={index === i ? 0 : -1}
          onKeyDown={(e) => moveChoice(e, i, onChange)}
          onClick={() => onChange(i)}
        >
          <span>
            <i />
          </span>
          {opt}
        </button>
      ))}
    </div>
  )
}

const shapes = [
  'M1 12C9 -9 15 33 23 12M23 12C31 -9 37 33 45 12',
  'M1 20L15 4V20L30 4V20L45 4',
  'M1 20V4H12V20H23V4H34V20H45V4',
]
export function SegmentedTwin({ index, onChange }: Choice) {
  return (
    <div className={s.segments} role="radiogroup" aria-label="Oscillator waveform">
      {['SIN', 'SAW', 'SQR'].map((name, i) => (
        <button
          key={name}
          type="button"
          role="radio"
          aria-checked={index === i}
          tabIndex={index === i ? 0 : -1}
          onClick={() => onChange(i)}
          onKeyDown={(e) => moveChoice(e, i, onChange)}
        >
          <svg viewBox="0 0 46 24" aria-hidden>
            <path d={shapes[i]} stroke="currentColor" strokeWidth="2.2" fill="none" strokeLinejoin="round" />
          </svg>
          {name}
        </button>
      ))}
    </div>
  )
}

export function SelectTwin({ index, onChange }: Choice) {
  return (
    <label className={s.field}>
      <span className={s.legend}>Mode</span>
      <span className={s.selector}>
        <select aria-label="Processing mode" value={index} onChange={(e) => onChange(Number(e.target.value))}>
          {['CLEAN', 'TAPE', 'TUBE', 'FUZZ'].map((opt, i) => (
            <option key={opt} value={i}>
              {opt}
            </option>
          ))}
        </select>
        <svg viewBox="0 0 16 16" aria-hidden>
          <path d="M3 6L8 11L13 6" stroke="currentColor" strokeWidth="1.8" fill="none" />
        </svg>
      </span>
    </label>
  )
}

export function NumberBoxTwin({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  const distance = useRef(0)
  const drag = useDrag((_dx, dy) => {
    distance.current -= dy
    const delta = Math.trunc(distance.current / 4)
    if (delta) onChange(Math.max(40, Math.min(240, value + delta)))
    distance.current -= delta * 4
  })
  const range = useRange('Tempo', value, onChange, 120, false, true)
  return (
    <div className={s.number}>
      <button
        type="button"
        className={s.key}
        aria-label="Decrease"
        disabled={value <= 40}
        onClick={() => onChange(value - 1)}
      >
        −
      </button>
      <div
        {...drag}
        {...range}
        onPointerDown={(e: PointerEvent<HTMLDivElement>) => {
          distance.current = 0
          drag.onPointerDown(e)
        }}
      >
        <b>{value}</b>
        <span>BPM</span>
      </div>
      <button
        type="button"
        className={s.key}
        aria-label="Increase"
        disabled={value >= 240}
        onClick={() => onChange(value + 1)}
      >
        +
      </button>
    </div>
  )
}

export function InputTwin({ text, setText }: { text: string; setText: (v: string) => void }) {
  return (
    <label className={s.field}>
      <span className={s.legend}>Preset name</span>
      <span className={s.entry}>
        <input
          aria-label="Preset name"
          placeholder="Preset name…"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
          <path d="M3 13L14 2L18 6L7 17L2 18Z M12 4L16 8" />
        </svg>
      </span>
    </label>
  )
}

export function ButtonTwin({ onClick }: { onClick: () => void }) {
  const [applied, setApplied] = useState(false)
  return (
    <div className={s.buttons}>
      <button
        type="button"
        className={s.key}
        data-primary
        onClick={() => {
          setApplied(true)
          onClick()
        }}
      >
        <i className={s.led} data-lit={applied} />
        {applied ? 'Applied' : 'Apply'}
      </button>
      <button
        type="button"
        className={s.key}
        onClick={() => {
          setApplied(false)
          onClick()
        }}
      >
        Reset
      </button>
    </div>
  )
}

export function TooltipTwin() {
  const [dismissed, setDismissed] = useState(false)
  const [pinned, setPinned] = useState(false)
  return (
    <span
      className={s.hint}
      data-dismissed={dismissed}
      data-pinned={pinned}
      onPointerEnter={() => setDismissed(false)}
      onBlur={() => {
        setPinned(false)
        setDismissed(false)
      }}
    >
      <button
        type="button"
        className={s.key}
        aria-label="Show hint"
        aria-description="Resets to 0 dB"
        onClick={() => {
          setPinned(!pinned)
          setDismissed(pinned)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            setPinned(false)
            setDismissed(true)
          }
        }}
      >
        <svg
          width="15"
          height="15"
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          aria-hidden
        >
          <circle cx="10" cy="10" r="8" />
          <path d="M10 9v5M10 5v2" />
        </svg>
        Show hint
      </button>
      <span role="tooltip">Resets to 0 dB</span>
    </span>
  )
}
