import { useId, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import {
  clamp01,
  sf,
  useDrag,
  useRange,
  useWheelStep,
  padKeys,
  type Position,
  type SharedValue,
} from './gestures'
import { percent, styleVars } from './Dials'
import s from './displays.module.css'

type PadProps = { value: Position; onChange: (v: Position) => void; tick?: number }
export function Pad({ value, onChange, tick }: PadProps) {
  const macro = tick !== undefined
  const { x, y } = value
  const drag = useDrag((dx, dy, el) =>
    onChange({ x: clamp01(x + dx / el.clientWidth), y: clamp01(y - dy / el.clientHeight) }),
  )
  const keys = padKeys(macro ? 'Granulation and deep FX' : 'Cutoff and resonance', value, onChange)
  function place(e: PointerEvent<HTMLDivElement>) {
    drag.onPointerDown(e)
    if (!e.isPrimary || e.button !== 0 || e.shiftKey) return
    const rect = e.currentTarget.getBoundingClientRect()
    onChange({
      x: clamp01((e.clientX - rect.left) / rect.width),
      y: clamp01((rect.bottom - e.clientY) / rect.height),
    })
  }
  return (
    <div className={s.screen}>
      <div className={s.displayHead}>
        <span>
          {macro ? 'Grain' : 'Cutoff'} <b>{percent(x)}</b>
        </span>
        <span>
          {macro ? 'FX' : 'Res'} <b>{percent(y)}</b>
        </span>
      </div>
      <div
        className={s.pad}
        {...keys}
        {...drag}
        onPointerDown={place}
        data-macro={macro}
        style={styleVars({ '--x': sf(100 * x) + '%', '--y': sf(100 * (1 - y)) + '%' })}
      >
        {macro ? (
          <svg viewBox="0 0 220 112" preserveAspectRatio="none" aria-hidden>
            {Array.from({ length: 14 }, (_, i) => {
              const height = sf(5 + i * 7.9)
              const crest = sf((1 - y) * 112 + (i - 6) * 4.5 + Math.sin(i * 0.48 + tick / 33) * 7)
              return (
                <path
                  key={i}
                  d={
                    'M0 ' +
                    height +
                    ' Q' +
                    sf(x * 115) +
                    ' ' +
                    height +
                    ' ' +
                    sf(x * 220) +
                    ' ' +
                    crest +
                    ' T220 ' +
                    height
                  }
                  stroke={i % 3 === 0 ? 'var(--hot)' : 'var(--signal)'}
                  strokeWidth={i === 6 ? 2 : 1}
                  fill="none"
                  opacity={sf(0.88 - Math.abs(i - 6) * 0.085)}
                />
              )
            })}
          </svg>
        ) : (
          <>
            <i />
            <i />
          </>
        )}
        <b />
      </div>
    </div>
  )
}

function Plot({
  label,
  info,
  path,
  axes,
  base,
  children,
}: {
  label: string
  info: string
  path: string
  axes: string[]
  base: number
  children: ReactNode
}) {
  const id = useId().replace(/:/g, '')
  return (
    <div className={s.screen}>
      <div className={s.displayHead}>
        <span>{label}</span>
        <b>{info}</b>
      </div>
      <div className={s.plot}>
        <svg viewBox="0 0 200 100" preserveAspectRatio="none" aria-hidden>
          <defs>
            <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
              <stop stopColor="var(--signal)" stopOpacity=".5" />
              <stop offset="1" stopColor="var(--signal)" stopOpacity=".08" />
            </linearGradient>
          </defs>
          <path d={'M0 ' + base + 'H200'} stroke="var(--grid)" strokeWidth="2" />
          <path d={path + 'L200 ' + base + 'H0Z'} fill={'url(#' + id + ')'} />
          <path
            d={path}
            stroke="var(--signal)"
            strokeWidth="2.25"
            fill="none"
            className={s.trace}
            strokeLinejoin="round"
          />
        </svg>
        {children}
      </div>
      <div className={s.axis}>
        {axes.map((v) => (
          <span key={v}>{v}</span>
        ))}
      </div>
    </div>
  )
}
const location = (x: number, y: number) => ({ left: sf(x * 100) + '%', top: sf(y * 100) + '%' })
const widthOf = (el: HTMLElement) => el.parentElement!.clientWidth
const heightOf = (el: HTMLElement) => el.parentElement!.clientHeight

export const initialEnvelope = { a: 0.58, d: 0.69, s: 0.51, r: 0.73 }
export function AdsrTwin({ envelope: [env, setEnv] }: { envelope: SharedValue<typeof initialEnvelope> }) {
  const { a, d, s: sustain, r } = env
  const peak = a * 0.27,
    hold = peak + d * 0.27,
    end = 1 - r * 0.27
  const h = sf((1 - sustain) * 100)
  const dragA = useDrag((dx, _, el) => setEnv({ ...env, a: clamp01(a + dx / (widthOf(el) * 0.27)) }))
  const dragDS = useDrag((dx, dy, el) =>
    setEnv({ ...env, d: clamp01(d + dx / (widthOf(el) * 0.27)), s: clamp01(sustain - dy / heightOf(el)) }),
  )
  const dragR = useDrag((dx, _, el) => setEnv({ ...env, r: clamp01(r - dx / (widthOf(el) * 0.27)) }))
  const attack = useRange('Attack', a, (n) => setEnv({ ...env, a: n }), 0.58)
  const ds = padKeys('Decay and sustain', { x: d, y: sustain }, ({ x, y }) => setEnv({ ...env, d: x, s: y }))
  const release = useRange('Release', r, (n) => setEnv({ ...env, r: n }), 0.73)
  const path =
    'M0 100L' + sf(peak * 200) + ' 0L' + sf(hold * 200) + ' ' + h + 'H' + sf(end * 200) + 'L200 100'
  return (
    <Plot
      label="ADSR"
      info={[a, d, sustain, r].map((n) => Math.round(n * 100)).join(' · ')}
      path={path}
      base={100}
      axes={['A', 'D', 'S', 'R']}
    >
      <div {...dragA} {...attack} style={location(peak, 0)} />
      <div {...dragDS} {...ds} style={location(hold, 1 - sustain)} />
      <div {...dragR} {...release} style={location(end, 1 - sustain)} />
    </Plot>
  )
}

export const initialBands = [
  { x: 0.27, gain: 6.2, w: 0.16 },
  { x: 0.68, gain: -7.4, w: 0.1 },
]
export function EqTwin({
  bandState: [bands, setBands],
  selection: [selected, selectBand],
}: {
  bandState: SharedValue<typeof initialBands>
  selection: SharedValue<number>
}) {
  const dbAt = (x: number) => bands.reduce((sum, b) => sum + b.gain * Math.exp(-(((x - b.x) / b.w) ** 2)), 0)
  const height = (db: number) => clamp01(0.5 - db / 24)
  const path = Array.from(
    { length: 101 },
    (_, i) => (i ? 'L' : 'M') + i * 2 + ' ' + sf(height(dbAt(i / 100)) * 100),
  ).join('')
  function useNode(i: number) {
    const { x, gain, w } = bands[i]
    function update(position: number, db: number, width: number) {
      selectBand(i)
      setBands((bs) =>
        bs.map((band, j) =>
          i !== j
            ? band
            : {
                x: clamp01(position),
                gain: Math.min(12, Math.max(-12, db)),
                w: Math.min(0.4, Math.max(0.025, width)),
              },
        ),
      )
    }
    const drag = useDrag((dx, dy, el) => update(x + dx / widthOf(el), gain - (dy * 24) / heightOf(el), w))
    const ref = useWheelStep((delta) => update(x, gain, w * Math.exp(-delta * 0.1)))
    const keys = padKeys('EQ band ' + (i + 1), { x, y: 0.5 + gain / 24 }, (v) =>
      update(v.x, (v.y - 0.5) * 24, w),
    )
    return {
      ...drag,
      ...keys,
      ref,
      style: location(x, height(dbAt(x))),
      'data-selected': selected === i,
      'aria-valuetext': Math.round(20 * 1000 ** x) + ' Hz, ' + gain.toFixed(1) + ' dB',
      onFocus: () => selectBand(i),
      onDoubleClick: () => update(initialBands[i].x, initialBands[i].gain, initialBands[i].w),
      onKeyDown(e: KeyboardEvent) {
        if (e.key === 'PageUp' || e.key === 'PageDown') {
          e.preventDefault()
          update(x, gain, w * (e.key === 'PageUp' ? 0.9 : 1.1))
        } else keys.onKeyDown(e)
      },
    }
  }
  const nodes = [useNode(0), useNode(1)]
  const { x, gain } = bands[selected]
  const freq = Math.round(20 * 1000 ** x)
  return (
    <Plot
      label="EQ"
      info={freq + ' Hz  ' + (gain > 0 ? '+' : '') + gain.toFixed(1) + ' dB'}
      path={path}
      base={50}
      axes={['20', '200', '2k', '20k']}
    >
      {nodes.map((props, i) => (
        <div key={i} {...props} />
      ))}
    </Plot>
  )
}
