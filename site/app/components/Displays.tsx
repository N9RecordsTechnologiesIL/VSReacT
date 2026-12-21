import { useId, useRef } from 'react'
import { sf } from './gestures'
import { Scale, percent, styleVars } from './Dials'
import s from './displays.module.css'

type Level = { theme: string; level: number }
function Vu({ level, peak }: { level: number; peak: number }) {
  const xy = (v: number, r: number) => {
    const a = (v - 0.5) * 1.68
    return [sf(110 + r * Math.sin(a)), sf(136 - r * Math.cos(a))]
  }
  const sweep = (a: number, b: number, r: number) => 'M' + xy(a, r) + 'A' + r + ',' + r + ' 0 0 1 ' + xy(b, r)
  const labels = ['−20', '−10', '−7', '−5', '−3', '−2', '−1', '0', '1', '2', '3']
  const db = [-20, -10, -7, -5, -3, -2, -1, 0, 1, 2, 3]
  const line = (v: number, r1: number, r2: number) => 'M' + xy(v, r1) + 'L' + xy(v, r2)
  const mark = (n: number) => Math.pow(10, (n - 3) / 20)
  return (
    <div className={s.vu}>
      <svg viewBox="0 0 220 112" aria-hidden>
        <path d={sweep(0, 1, 91)} stroke="#363029" strokeWidth="1" fill="none" />
        <path d={sweep(0, mark(0), 96)} stroke="#29241e" strokeWidth="2" fill="none" />
        <path d={sweep(mark(0), 1, 97)} stroke="#bc3018" strokeWidth="6" fill="none" />
        {Array.from({ length: 51 }, (_, i) => (
          <path
            key={i}
            d={line(i / 50, 90, i % 5 === 0 ? 83 : 87)}
            stroke="#383027"
            strokeWidth={i % 5 === 0 ? 1.3 : 0.65}
          />
        ))}
        {db.map((n, i) => {
          const v = mark(n),
            [x, y] = xy(v, 114)
          return (
            <g key={n} fill={n > 0 ? '#b42b16' : '#302722'}>
              <path d={line(v, 95, 104)} stroke={n > 0 ? '#b42b16' : '#302722'} strokeWidth="1.7" />
              <text
                x={x}
                y={y + 3.3}
                fontSize="10"
                fontWeight="800"
                textAnchor="middle"
                transform={'rotate(' + sf((v - 0.5) * 96) + ' ' + x + ' ' + y + ')'}
              >
                {labels[i]}
              </text>
            </g>
          )
        })}
        <text x="110" y="81" fontSize="15" letterSpacing="2" fontWeight="900" textAnchor="middle">
          VU
        </text>
        <path d={line(level, 0, 109)} className={s.needle} strokeWidth="1.75" stroke="#1b1917" />
        <path d="M72 113Q110 83 148 113Z" fill="#22201b" />
        <circle cx="199" cy="94" r="4" fill={peak > mark(0) ? '#f3491a' : '#771b10'} stroke="#48281e" />
      </svg>
    </div>
  )
}

export function MeterTwin({ theme, level, tick }: Level & { tick: number }) {
  const peak = useRef({ value: level, held: tick })
  if (level >= peak.current.value) peak.current = { value: level, held: tick }
  else if (tick - peak.current.held > 30) peak.current.value = Math.max(level, peak.current.value - 0.012)
  const max = peak.current.value
  const db = (v: number) => (20 * Math.log10(Math.max(0.001, v)) + 3).toFixed(1)
  const analog = ['inst', 'steel', 'carbon'].includes(theme)
  return (
    <div
      className={s.meter}
      role="meter"
      aria-label="Output"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(level * 100)}
      aria-valuetext={db(level) + ' dB'}
    >
      {analog ? (
        <Vu level={level} peak={max} />
      ) : (
        <div className={s.meterDisplay}>
          <div className={s.displayHead}>
            <span>Out</span>
            <b>{db(level)} dB</b>
          </div>
          <div className={s.ladder}>
            {Array.from({ length: 30 }, (_, i) => (
              <i key={i} data-on={(i + 0.5) / 30 < level} data-peak={i === Math.round(29 * max)} />
            ))}
          </div>
          <div className={s.dbScale}>
            <span>−∞</span>
            {[-12, -6, -3, 0].map((n) => (
              <span key={n} style={{ left: sf(100 * 10 ** ((n - 3) / 20)) + '%' }}>
                {n}
              </span>
            ))}
            <span>+3</span>
          </div>
        </div>
      )}
    </div>
  )
}

export function RingTwin({ theme, level }: Level) {
  return (
    <div
      className={s.ring}
      role="meter"
      aria-label="Level"
      aria-valuenow={Math.round(level * 100)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <Scale theme={theme} value={level} meter />
      <b>
        {Math.round(level * 100)}
        <small>%</small>
      </b>
      <span>Level</span>
    </div>
  )
}

export function OrbTwin({ level, tick }: Level & { tick: number }) {
  return (
    <div
      className={s.orb}
      role="img"
      aria-label={'Signal ' + percent(level)}
      style={styleVars({
        '--power': sf(0.72 + level * 0.28),
        '--rotation': sf(tick * 1.2) + 'deg',
        '--bloom': sf(0.3 + level * 0.7),
      })}
    >
      <i />
      <i />
      <i />
      <b />
    </div>
  )
}

export function Signal({ bars, wave }: { bars?: number[]; wave?: number[] }) {
  const uid = useId().replace(/:/g, '')
  const path = wave
    ?.map((v, i) => (i ? 'L' : 'M') + sf((i * 220) / (wave.length - 1)) + ' ' + sf(50 - v * 46))
    .join('')
  const label = bars ? 'Spectrum' : 'Waveform'
  return (
    <div className={s.scope} role="img" aria-label={label}>
      <div className={s.displayHead}>
        <span>{label}</span>
        <b>{bars ? 'dB' : '200 ms'}</b>
      </div>
      <svg viewBox="0 0 220 100" className={s.scopeTrace} aria-hidden>
        <defs>
          <linearGradient id={uid} x1="0" x2="0" y1="1" y2="0">
            <stop stopColor="var(--signal)" stopOpacity={bars?.length ? 0.45 : 0.04} />
            <stop offset=".7" stopColor="var(--signal)" stopOpacity={bars ? 1 : 0.3} />
            <stop offset="1" stopColor="var(--hot)" stopOpacity={bars ? 1 : 0.5} />
          </linearGradient>
          <pattern id={uid + '-grid'} width="22" height="25" patternUnits="userSpaceOnUse">
            <path d="M0 25V0H22" fill="none" stroke="var(--grid)" strokeWidth="1.25" />
          </pattern>
        </defs>
        <rect width="220" height="100" fill={'url(#' + uid + '-grid)'} />
        {wave && (
          <>
            <path d="M0 50H220" stroke="var(--grid)" strokeWidth="2" />
            <path d={path + 'L220 100H0Z'} fill={'url(#' + uid + ')'} />
            <path
              d={path}
              fill="none"
              stroke="var(--signal)"
              strokeWidth="2.1"
              strokeLinejoin="round"
              className={s.trace}
            />
          </>
        )}
        {bars &&
          bars.map((v, i) => {
            const w = 220 / bars.length,
              x = sf(i * w + 1)
            return (
              <g key={i}>
                <rect
                  x={x}
                  y={sf(100 - v * 94)}
                  width={sf(w - 2)}
                  height={sf(v * 94)}
                  rx="1.3"
                  fill={'url(#' + uid + ')'}
                />
                <rect x={x} y={sf(96 - v * 94)} width={sf(w - 2)} height="2" fill="var(--hot)" />
              </g>
            )
          })}
      </svg>
      <div className={s.axis}>
        {(bars ? ['20', '100', '1k', '5k', '20k'] : ['−200', '−100', '0']).map((v) => (
          <span key={v}>{v}</span>
        ))}
      </div>
    </div>
  )
}

export function ProgressTwin({ value }: { value: number }) {
  return (
    <div
      className={s.progress}
      role="progressbar"
      aria-label="Rendering"
      aria-valuenow={Math.round(value * 100)}
    >
      <div className={s.displayHead}>
        <span>Rendering</span>
        <b>{percent(value)}</b>
      </div>
      <div>
        <i style={{ width: percent(value) }} />
      </div>
    </div>
  )
}

export function SpinnerTwin() {
  return (
    <div className={s.busy} role="status" aria-label="Loading">
      <svg viewBox="0 0 60 60" aria-hidden>
        <circle cx="30" cy="30" r="23" stroke="var(--line)" strokeWidth="4" fill="none" />
        <circle
          cx="30"
          cy="30"
          r="23"
          stroke="var(--accent)"
          strokeWidth="4"
          strokeDasharray="49 100"
          strokeLinecap="round"
          fill="none"
        />
        <circle
          cx="30"
          cy="30"
          r="15"
          stroke="var(--accent)"
          strokeWidth="1.8"
          strokeDasharray="20 75"
          fill="none"
          opacity=".6"
        />
      </svg>
    </div>
  )
}
