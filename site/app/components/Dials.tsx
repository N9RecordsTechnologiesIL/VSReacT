import { useId, type CSSProperties } from 'react'
import { clamp01, sf, useDrag, useRange } from './gestures'
import s from './dials.module.css'

export const physical = (t: string) => ['inst', 'metal', 'steel', 'carbon'].includes(t)
export const percent = (value: number) => Math.round(value * 100) + '%'
export const styleVars = (entries: Record<string, string | number>) => entries as CSSProperties
export const asset = (name: string) => 'url("/controls/' + name + '.webp")'
type Continuous = { theme: string; value: number; onChange: (value: number) => void }

const angle = (v: number) => sf(v * 270 - 135)
function point(v: number, r: number) {
  const a = (angle(v) * Math.PI) / 180
  return [sf(60 + Math.sin(a) * r), sf(60 - Math.cos(a) * r)]
}
const arc = (v: number, r: number) =>
  'M' + point(0, r) + 'A' + r + ',' + r + ' 0 ' + (v > 0.5 ? 1 : 0) + ' 1 ' + point(v, r)

export function Scale({
  value,
  theme,
  hardware = false,
  meter = false,
}: {
  value: number
  theme: string
  hardware?: boolean
  meter?: boolean
}) {
  const paint = useId().replace(/:/g, '')
  const material = physical(theme) && !meter
  const numbered = material && hardware
  const segments = theme === 'neon' || (meter && physical(theme))
  const radius = hardware ? 46 : 47
  const tickCount = segments ? 49 : numbered ? 41 : 51
  const track = arc(1, radius)
  const [x, y] = point(value, radius)
  return (
    <svg viewBox="0 0 120 120" aria-hidden className={s.scale}>
      <defs>
        <linearGradient id={paint} x2="1" y2="0" gradientUnits="objectBoundingBox">
          <stop stopColor="var(--signal)" />
          <stop offset="1" stopColor="var(--hot)" />
        </linearGradient>
      </defs>
      {theme === 'bp' && (
        <g stroke="var(--muted)" strokeWidth=".65" fill="none">
          <circle cx="60" cy="60" r="39" strokeDasharray="2 3" />
          <path d="M60 3V29 M60 91V117 M3 60H29 M91 60H117" />
        </g>
      )}
      {Array.from({ length: tickCount }, (_, i) => {
        const t = i / (tickCount - 1)
        const major = i % (numbered ? 4 : 5) === 0
        const end = numbered ? 46 : segments ? 52 : material ? 54 : 56
        const start = end - (segments ? 9 : major ? 6 : 2.8)
        const [x1, y1] = point(t, start),
          [x2, y2] = point(t, end)
        const [lx, ly] = point(t, 54)
        return (
          <g key={i}>
            <line
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={
                segments
                  ? t <= value && value > 0
                    ? t > 0.85
                      ? 'var(--hot)'
                      : 'var(--signal)'
                    : 'var(--line)'
                  : 'currentColor'
              }
              strokeWidth={segments ? 2.95 : major ? 1.45 : 0.8}
              opacity={segments ? 1 : major ? 0.94 : 0.52}
            />
            {numbered && major && (
              <text
                x={lx}
                y={ly + 2.5}
                fontSize="7.3"
                fontWeight="700"
                fill="currentColor"
                textAnchor="middle"
              >
                {i / 4}
              </text>
            )}
          </g>
        )
      })}
      {!segments && !numbered && (
        <g
          fill="none"
          strokeLinecap={theme === 'bp' ? 'butt' : 'round'}
          strokeWidth={material ? 2.1 : theme === 'bp' ? 2.8 : 6.5}
        >
          <path d={track} stroke={material ? '#0006' : 'var(--line)'} />
          <path
            d={arc(value, radius)}
            stroke={material ? 'var(--accent)' : 'url(#' + paint + ')'}
            className={s.liveArc}
          />
          {!material && (
            <circle cx={x} cy={y} r="4.1" fill="var(--tx)" stroke="var(--screen)" strokeWidth="1.6" />
          )}
        </g>
      )}
    </svg>
  )
}

export function KnobTwin({
  theme,
  value,
  onChange,
  label = 'Gain',
  hardware = false,
  mini = false,
  reset = 0.7,
}: Continuous & { label?: string; hardware?: boolean; mini?: boolean; reset?: number }) {
  const drag = useDrag((_dx, dy) => onChange(clamp01(value - dy * 0.006)))
  const range = useRange(label, value, onChange, reset, true)
  const cap = physical(theme) || hardware
  return (
    <div
      {...drag}
      {...range}
      className={s.knob}
      data-hardware={hardware}
      data-mini={mini}
      style={styleVars({
        '--angle': angle(value) + 'deg',
        '--dial': physical(theme) ? asset('dial-' + theme) : 'none',
      })}
    >
      <Scale value={value} theme={theme} hardware={hardware} />
      {cap && (
        <div className={s.cap}>
          <i />
        </div>
      )}
      {!mini && (
        <div className={s.dialText} data-below={cap}>
          <b>
            {Math.round(value * 100)}
            <small>%</small>
          </b>
          {!cap && <em>{label}</em>}
        </div>
      )}
    </div>
  )
}

export function HWKnobTwin(props: Continuous) {
  return <KnobTwin {...props} label="Drive" hardware reset={0.66} />
}

export function SliderTwin({
  theme,
  value,
  onChange,
  vertical = false,
  cross = false,
  label,
  mini = false,
}: Continuous & { vertical?: boolean; cross?: boolean; label?: string; mini?: boolean }) {
  const name = label || (cross ? 'Dry/wet' : vertical ? 'Output level' : 'Mix')
  const range = useRange(name, value, onChange, 0.5, vertical)
  const drag = useDrag((dx, dy, el) => {
    const track = el.getBoundingClientRect()
    onChange(clamp01(value + (vertical ? -dy / track.height : dx / track.width)))
  })
  const dry = Math.round(100 - value * 100)
  return (
    <div
      className={s.sliderBox}
      data-vertical={vertical}
      data-cross={cross}
      data-mini={mini}
      style={styleVars({
        '--fill': sf(100 * value) + '%',
        '--cap': physical(theme) ? asset('fader-' + theme) : 'none',
      })}
    >
      {!vertical && (
        <div className={s.ends}>
          <span>{cross ? 'Dry' : name}</span>
          <b>{cross ? dry + ' / ' + (100 - dry) : percent(value)}</b>
          {cross && <span>Wet</span>}
        </div>
      )}
      <div
        {...drag}
        {...range}
        className={s.slider}
        onPointerDown={(e) => {
          drag.onPointerDown(e)
          if (
            !e.isPrimary ||
            e.button !== 0 ||
            e.shiftKey ||
            (e.target as HTMLElement).closest('[data-thumb]')
          )
            return
          const rect = e.currentTarget.getBoundingClientRect()
          onChange(
            clamp01(
              vertical ? (rect.bottom - e.clientY) / rect.height : (e.clientX - rect.left) / rect.width,
            ),
          )
        }}
      >
        <div className={s.rail}>
          <i />
        </div>
        {!mini && (
          <div className={s.ticks} aria-hidden>
            {Array.from({ length: 21 }, (_, i) => (
              <i key={i}>{vertical && i % 5 === 0 && <span>{100 - i * 5}</span>}</i>
            ))}
          </div>
        )}
        <div className={s.thumb} data-thumb="" />
      </div>
      {vertical && <b className={s.faderValue}>{percent(value)}</b>}
    </div>
  )
}

export function CrossfaderTwin(props: Continuous) {
  return <SliderTwin {...props} cross />
}
