'use client'

// THE INSTRUMENT — vsreact.n9records.com
// Hero states the claim; the bench proves it. Every zone of the plugin
// mock is live and traces to its own line of the demo source: knobs,
// meter, title bar, NATIVE badge, hint bar, canvas, window chrome.

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react'
import Link from 'next/link'
import styles from './page.module.css'
import { SiteHeader } from './SiteHeader'
import { CopyButton } from './CopyButton'
import { STASH, TAGLINE, STEPS, FEATURES, SHOWCASE_BODY } from './variants/content'

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))

const GAIN_DEFAULT = 10 / 11 // 0.0 dB on the -60..+6 range
const PAN_DEFAULT = 0.5 // centre

type Zone = 'gain' | 'pan' | 'meter' | 'title' | 'badge' | 'hint' | 'view' | 'app' | null

function arcPath(value: number, origin = 0): string {
  const start = ((-135 + 270 * origin) * Math.PI) / 180
  const end = ((-135 + 270 * clamp01(value)) * Math.PI) / 180
  const r = 40
  const x0 = 50 + r * Math.sin(start)
  const y0 = 50 - r * Math.cos(start)
  const x1 = 50 + r * Math.sin(end)
  const y1 = 50 - r * Math.cos(end)
  const large = 270 * Math.abs(clamp01(value) - origin) > 180 ? 1 : 0
  return `M ${x0} ${y0} A ${r} ${r} 0 ${large} ${value < origin ? 0 : 1} ${x1} ${y1}`
}

function Knob({
  label,
  value,
  text,
  defaultValue,
  hot,
  onChange,
  onActive,
}: {
  label: string
  value: number
  text: string
  defaultValue: number
  hot: boolean
  onChange: (v: number) => void
  onActive: (active: boolean) => void
}) {
  const start = useRef({ y: 0, v: 0 })

  const onPointerDown = useCallback(
    (e: PointerEvent<HTMLDivElement>) => {
      if (!e.isPrimary || e.button !== 0) return
      e.currentTarget.focus({ preventScroll: true })
      e.currentTarget.setPointerCapture(e.pointerId)
      start.current = { y: e.clientY, v: value }
      onActive(true)
    },
    [value, onActive],
  )

  const onPointerMove = useCallback(
    (e: PointerEvent<HTMLDivElement>) => {
      if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
      const next = clamp01(start.current.v - (e.clientY - start.current.y) * (e.shiftKey ? 0.0005 : 0.005))
      start.current = { y: e.clientY, v: next }
      onChange(next)
    },
    [onChange],
  )

  const onPointerUp = useCallback(
    (e: PointerEvent<HTMLDivElement>) => {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
      onActive(false)
    },
    [onActive],
  )

  const onKeyDown = useCallback(
    (e: KeyboardEvent<HTMLDivElement>) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const step = e.shiftKey ? 0.001 : 0.01
      switch (e.key) {
        case 'ArrowUp':
        case 'ArrowRight': onChange(clamp01(value + step)); break
        case 'ArrowDown':
        case 'ArrowLeft': onChange(clamp01(value - step)); break
        case 'PageUp': onChange(clamp01(value + 0.1)); break
        case 'PageDown': onChange(clamp01(value - 0.1)); break
        case 'Home': onChange(0); break
        case 'End': onChange(1); break
        case '0':
        case 'Backspace': onChange(defaultValue); break
        default: return
      }
      e.preventDefault()
    },
    [value, onChange, defaultValue],
  )

  const dial = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const element = dial.current
    if (!element) return
    function wheel(event: WheelEvent) {
      if (document.activeElement !== element || !event.deltaY || event.ctrlKey || event.metaKey) return
      event.preventDefault()
      onChange(clamp01(value - Math.sign(event.deltaY) * (event.shiftKey ? 0.001 : 0.03)))
    }
    element.addEventListener('wheel', wheel, { passive: false })
    return () => element.removeEventListener('wheel', wheel)
  }, [value, onChange])

  const angle = -135 + 270 * clamp01(value)

  return (
    <div className={`${styles.knobGroup} ${hot ? styles.knobHot : ''}`}>
      <div
        className={styles.knob}
        role="slider"
        tabIndex={0}
        aria-label={label} aria-description="Drag, scroll or use the arrow keys. Double-click to reset."
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(value * 100)}
        aria-valuetext={text}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onKeyDown={onKeyDown}
        ref={dial}
        onPointerCancel={onPointerUp}
        onLostPointerCapture={() => onActive(false)}
        onDoubleClick={() => onChange(defaultValue)}
        onMouseEnter={() => onActive(true)}
        onMouseLeave={() => onActive(false)}
        onFocus={() => onActive(true)}
        onBlur={() => onActive(false)}
      >
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <path d={arcPath(1)} className={styles.arcTrack} />
          <path d={arcPath(value, label === 'PAN' ? 0.5 : 0)} className={styles.arcValue} />
        </svg>
        <i className={styles.cap} style={{ transform: `rotate(${angle}deg)` }} aria-hidden="true" />
      </div>
      <span className={styles.knobValue}>{text}</span>
      <span className={styles.knobLabel}>{label}</span>
    </div>
  )
}

function useReveal() {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    if (!('IntersectionObserver' in window)) return
    const targets = document.querySelectorAll('[data-reveal]')
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.remove(styles.pending)
            observer.unobserve(entry.target)
          }
        }
      },
      { rootMargin: '60px' },
    )

    targets.forEach((t) => {
      if (t.getBoundingClientRect().top > window.innerHeight) t.classList.add(styles.pending)
      observer.observe(t)
    })
    return () => observer.disconnect()
  }, [])
}

// The displayed snippet and clipboard payload share one source of truth.
const example: [Zone, string][] = [
  [null, 'import { render, View, Text, ParamKnob,'],
  [null, '  NativeView } from "@vsreact/core";'],
  [null, ''],
  ['app', 'render('],
  ['app', '  <View className="flex-1 bg-zinc-950 p-4">'],
  ['title', '    <View className="flex-row justify-between">'],
  ['title', '      <Text>VSReacT Gain</Text>'],
  ['badge', '      <Text className="text-red-400">NATIVE</Text>'],
  ['title', '    </View>'],
  ['view', '    <View className="flex-1 flex-row items-center'],
  ['view', '      justify-center gap-6">'],
  ['gain', '      <ParamKnob paramId="gain" size={88} />'],
  ['pan', '      <ParamKnob paramId="pan" bipolar />'],
  ['meter', '      <NativeView nativeId="meter" className="w-12 h-32" />'],
  ['view', '    </View>'],
  ['hint', '    <Text>Double-click a knob to reset.</Text>'],
  ['app', '  </View>'],
  ['app', ');'],
]
const source = example.map(([, line]) => line).join('\n')

function ExampleSource({ zone }: { zone: Zone }) {
  return (
    <figure className={styles.example}>
      <figcaption>
        <span>main.tsx</span>
        <CopyButton text={source} label="gain editor example" />
      </figcaption>
      <pre className={styles.code} tabIndex={0} aria-label="Gain editor source">
        <code>{example.map(([part, line], i) => (
          <span key={i} className={`${styles.codeLine} ${part && part === zone ? styles.hl : ''}`}>
            {line.split(/("[^"]*"|\b(?:import|from|render|View|Text|ParamKnob|NativeView)\b)/).map((chunk, j) =>
              j % 2 === 0 ? chunk : <span key={j} className={chunk.startsWith('"') ? styles.str : styles.tag}>{chunk}</span>,
            )}
            {'\n'}
          </span>
        ))}</code>
      </pre>
    </figure>
  )
}

/**
 * The hero signal: one continuous EKG line that enters from the left edge
 * of the screen at the headline's baseline, rises up and AROUND the two
 * text lines (never crossing them — geometry is measured from the real
 * rendered spans), steps down past "VST.", and exits right. Flat runs with
 * a few sharp pulse spikes, like a heart monitor.
 */
function useHeroSignal(
  wrapRef: React.RefObject<HTMLDivElement | null>,
  l1Ref: React.RefObject<HTMLSpanElement | null>,
  l2Ref: React.RefObject<HTMLSpanElement | null>,
) {
  const [d, setD] = useState<string | null>(null)

  useEffect(() => {
    const wrap = wrapRef.current
    const l1 = l1Ref.current
    const l2 = l2Ref.current
    if (!wrap || !l1 || !l2) return

    const compute = () => {
      const W = wrap.offsetWidth
      const H = wrap.offsetHeight
      if (W === 0 || H === 0) return
      const r1 = l1.offsetLeft + l1.offsetWidth // right edge of "Write React."
      const t2 = l2.offsetTop // top of "Ship native VST."
      const rect = wrap.getBoundingClientRect()

      const p = Math.min(26, Math.max(14, W * 0.035)) // breathing room around glyphs
      const yTop = -p
      const yStep = Math.max(t2 - p * 0.55, yTop + 24) // shelf above line 2
      const xStep = Math.min(r1 + p, W - 30) // corner after "React."
      const yBase = H + p * 0.55 // the EKG baseline under everything
      const tailL = Math.max(rect.left, 0) + p + 40 // out to the viewport edge
      const tailR = Math.max(window.innerWidth - rect.right, 0) + p + 40

      const spike = (x: number, y: number, s = 16) =>
        `L ${x} ${y} L ${x + 8} ${y - s} L ${x + 16} ${y + s * 0.62} L ${x + 24} ${y}`

      const parts = [
        `M ${-tailL} ${yBase}`,
        spike(-tailL * 0.55 - p, yBase, 12),
        `L ${-p} ${yBase}`,
        `L ${-p} ${yTop}`,
        spike(Math.max(40, r1 * 0.34), yTop),
        `L ${xStep} ${yTop}`,
        `L ${xStep} ${yStep}`,
      ]
      if (W + p - xStep > 110) parts.push(spike(xStep + (W - xStep) * 0.42, yStep, 12))
      parts.push(
        `L ${W + p} ${yStep}`,
        `L ${W + p} ${yBase}`,
        spike(W + p + tailR * 0.4, yBase, 12),
        `L ${W + tailR} ${yBase}`,
      )
      setD(parts.join(' '))
    }

    compute()
    const ro = new ResizeObserver(compute)
    ro.observe(wrap)
    ro.observe(l1)
    ro.observe(l2)
    window.addEventListener('resize', compute)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', compute)
    }
  }, [wrapRef, l1Ref, l2Ref])

  return d
}

export default function Home() {
  const [gain, setGain] = useState(GAIN_DEFAULT)
  const [pan, setPan] = useState(PAN_DEFAULT)
  const heroWrapRef = useRef<HTMLDivElement>(null)
  const heroL1Ref = useRef<HTMLSpanElement>(null)
  const heroL2Ref = useRef<HTMLSpanElement>(null)
  const heroSignal = useHeroSignal(heroWrapRef, heroL1Ref, heroL2Ref)
  const [knobZone, setKnobZone] = useState<'gain' | 'pan' | null>(null)
  const [titleHover, setTitleHover] = useState(false)
  const [badgeHover, setBadgeHover] = useState(false)
  const [meterHover, setMeterHover] = useState(false)
  const [hintHover, setHintHover] = useState(false)
  const [canvasHover, setCanvasHover] = useState(false)
  const [windowHover, setWindowHover] = useState(false)
  useReveal()

  // Zone priority mirrors real plugin hit-testing: innermost control wins.
  const zone: Zone =
    knobZone ??
    (titleHover ? 'title'
    : badgeHover ? 'badge'
    : meterHover ? 'meter'
    : hintHover ? 'hint'
    : canvasHover ? 'view'
    : windowHover ? 'app'
    : null)

  const gainDb = -60 + gain * 66
  const gainText = `${gainDb >= 0 ? '+' : ''}${gainDb.toFixed(1)} dB`
  const panPos = pan * 2 - 1
  const panText =
    Math.abs(panPos) < 0.02 ? 'C' : panPos < 0 ? `L ${Math.round(-panPos * 100)}` : `R ${Math.round(panPos * 100)}`

  // Same constant-power pan law and silence threshold as GainPlugin.cpp.
  const angle = pan * Math.PI / 2
  const channel = (weight: number) => {
    if (gainDb <= -60 || weight < 1e-12) return { value: 0, text: '−∞' }
    const db = gainDb + 20 * Math.log10(weight * Math.SQRT2)
    return { value: clamp01((db + 60) / 66), text: (Math.abs(db) < 0.05 ? 0 : db).toFixed(1) }
  }
  const { value: meterL, text: meterLDb } = channel(Math.cos(angle))
  const { value: meterR, text: meterRDb } = channel(Math.sin(angle))

  const hint =
    zone === 'gain' ? `param "gain" · ${gainText} — automation-safe host binding`
    : zone === 'pan' ? `param "pan" · ${panText} — automation-safe host binding`
    : zone === 'title' ? '<Text> — measured by Yoga, painted by juce::Graphics'
    : zone === 'badge' ? '<Text> "NATIVE" — zero webview. every pixel is native'
    : zone === 'meter' ? '<NativeView "meter"> — a juce::Component fed by the audio thread'
    : zone === 'hint' ? 'The hint maps to the last Text element in the example.'
    : zone === 'view' ? '<View> — Yoga flexbox layout, styled by className'
    : zone === 'app' ? 'plugin window — render(<App />) mounts your tree'
    : 'Drag a knob or use the arrow keys. Double-click to reset.'

  return (
    <div className={styles.page}>
      <SiteHeader />
      <main id="content">
        <section className={styles.hero}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logos/vsreact-animated.svg" alt="" className={styles.heroLogo} aria-hidden="true" />

          <div className={styles.heroInner}>
            <span className={`${styles.heroKicker} ${styles.rise}`}>{TAGLINE.toUpperCase()}</span>
            <div className={`${styles.heroTitleWrap} ${styles.rise} ${styles.d1}`} ref={heroWrapRef}>
              {heroSignal ? (
                <svg className={styles.heroOutline} aria-hidden="true" focusable="false">
                  <path d={heroSignal} pathLength={1000} className={styles.heroOutlineGhost} />
                  <path d={heroSignal} pathLength={1000} className={styles.heroOutlineLive} />
                </svg>
              ) : null}
              <h1 className={styles.heroTitle}>
                <span className={styles.heroLine} ref={heroL1Ref}>
                  Write React.
                </span>
                <br />
                <span className={styles.heroLine} ref={heroL2Ref}>
                  Ship <span className={styles.heroRed}>native</span> VST.
                </span>
              </h1>
            </div>
            <p className={`${styles.heroLede} ${styles.rise} ${styles.d2}`}>
              Build audio plugin interfaces in React. VSReacT runs your TSX inside JUCE and paints each control natively.
            </p>
            <div className={`${styles.heroCtas} ${styles.rise} ${styles.d2}`}>
              <Link className={styles.heroBtn} href="/docs/quick-start">Quick start</Link>
              <div className={styles.install}>
                <code>bun add @vsreact/core</code>
                <CopyButton text="bun add @vsreact/core" label="install command" />
              </div>
            </div>
          </div>
        </section>

        <section className={styles.stage} id="bench">
          <div className={styles.demoHeading}>
            <h2 className={styles.thesis}>Try the <span>controls.</span></h2>
            <Link href="/components">Browse components →</Link>
          </div>
          <div className={styles.bench}>
            <div
              className={`${styles.plugin} ${zone === 'app' ? styles.zoneOn : ''}`}
              onMouseEnter={() => setWindowHover(true)}
              onMouseLeave={() => setWindowHover(false)}
            >
              <div className={styles.pluginBar}>
                <i aria-hidden="true" />
                <span
                  className={`${styles.barTitle} ${zone === 'title' ? styles.chipOn : ''}`}
                  onMouseEnter={() => setTitleHover(true)}
                  onMouseLeave={() => setTitleHover(false)}
                >
                  VSReacT Gain
                </span>
                <button type="button" className={styles.reset} onClick={() => {
                  setGain(GAIN_DEFAULT)
                  setPan(PAN_DEFAULT)
                }}>Reset</button>
                <em
                  className={zone === 'badge' ? styles.chipOn : ''}
                  onMouseEnter={() => setBadgeHover(true)}
                  onMouseLeave={() => setBadgeHover(false)}
                >
                  NATIVE
                </em>
              </div>
              <div
                className={`${styles.pluginBody} ${zone === 'view' ? styles.canvasOn : ''}`}
                onMouseEnter={() => setCanvasHover(true)}
                onMouseLeave={() => setCanvasHover(false)}
              >
                <div className={styles.knobs}>
                  <Knob
                    label="GAIN"
                    value={gain}
                    text={gainText}
                    defaultValue={GAIN_DEFAULT}
                    hot={zone === 'gain'}
                    onChange={setGain}
                    onActive={(a) => setKnobZone(a ? 'gain' : null)}
                  />
                  <Knob
                    label="PAN"
                    value={pan}
                    text={panText}
                    defaultValue={PAN_DEFAULT}
                    hot={zone === 'pan'}
                    onChange={setPan}
                    onActive={(a) => setKnobZone(a ? 'pan' : null)}
                  />
                </div>
                <div
                  className={`${styles.meter} ${zone === 'meter' ? styles.meterOn : ''}`}
                  onMouseEnter={() => setMeterHover(true)}
                  onMouseLeave={() => setMeterHover(false)}
                  role="img"
                  aria-label={`Output level — left ${meterLDb} dB, right ${meterRDb} dB`}
                >
                  <div className={styles.meterCol}>
                    <span className={styles.meterVal} data-show={zone === 'meter' ? 'true' : undefined}>
                      {meterLDb}
                    </span>
                    <div className={styles.meterTrack} data-hot={meterL > GAIN_DEFAULT + 1e-9 ? 'true' : undefined}>
                      {/* the LED gradient lives on the track; this cover dims the unlit part */}
                      <i style={{ height: `${100 - meterL * 100}%` }} />
                    </div>
                    <span>L</span>
                  </div>
                  <div className={styles.meterCol}>
                    <span className={styles.meterVal} data-show={zone === 'meter' ? 'true' : undefined}>
                      {meterRDb}
                    </span>
                    <div className={styles.meterTrack} data-hot={meterR > GAIN_DEFAULT + 1e-9 ? 'true' : undefined}>
                      <i style={{ height: `${100 - meterR * 100}%` }} />
                    </div>
                    <span>R</span>
                  </div>
                </div>
              </div>
              <div
                className={`${styles.pluginFoot} ${zone === 'hint' ? styles.footHot : ''}`}
                data-live={zone ? 'true' : undefined}
                onMouseEnter={() => setHintHover(true)}
                onMouseLeave={() => setHintHover(false)}
              >
                {hint}
              </div>
            </div>

            <ExampleSource zone={zone} />
          </div>
          <p className={styles.benchNote} data-reveal>
            Focus a knob to highlight its JSX. The demo simulates the meter. The snippet needs
            gain and pan parameters and a registered meter view.
          </p>
        </section>

        <section className={styles.signal} data-reveal>
          <h2 className={styles.sectionTitle}>How your tree becomes pixels</h2>
          <ol className={styles.signalRow}>
            {STEPS.map(([n, name, detail]) => (
              <li key={n}>
                <span className={styles.signalNum}>{n}</span>
                <strong>{name}</strong>
                <p>{detail}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className={styles.ledger} data-reveal>
          <h2 className={styles.sectionTitle}>The rest of the toolkit</h2>
          <div className={styles.ledgerGrid}>
            {FEATURES.map(([title, body]) => (
              <article key={title}>
                <strong>{title}</strong>
                <p>{body}</p>
              </article>
            ))}
          </div>
          <Link className={styles.ledgerDocs} href="/docs">
            READ THE FULL DOCUMENTATION →
          </Link>
        </section>

        <section className={styles.data} data-reveal>
          <div className={styles.dataPanel}>
            <div className={styles.dataCopy}>
              <span className={styles.dataTag}>PLUGIN ANALYTICS</span>
              <h2 className={styles.dataTitle}>
                PostHog, <span>native.</span>
              </h2>
              <p>
                See which controls, panels and presets your users reach for. <code>@vsreact/posthog</code>{' '}
                captures from your React UI and the native bridge delivers over HTTPS, off the
                audio thread. The API key never enters the JS bundle.
              </p>
              <pre className={styles.dataCode}>
                <code>
                  <span className={styles.kw}>import</span>
                  {' { usePostHogParameters } '}
                  <span className={styles.kw}>from</span>{' '}
                  <span className={styles.str}>"@vsreact/posthog"</span>;{'\n\n'}
                  <span className={styles.fn}>usePostHogParameters</span>
                  {'();  '}
                  <em className={styles.live}>{'// every knob your users touch'}</em>
                </code>
              </pre>
              <Link className={styles.dataCta} href="/docs/posthog">
                WIRE UP ANALYTICS →
              </Link>
            </div>
            <div className={styles.dataFeed} aria-hidden="true">
              <span className={styles.dataFeedHead}>
                <i /> SAMPLE EVENTS
              </span>
              <div>
                <b>parameter_changed</b>
                <span>gain · +2.4 dB</span>
              </div>
              <div>
                <b>preset_loaded</b>
                <span>&quot;Warm Tape&quot;</span>
              </div>
              <div>
                <b>parameter_changed</b>
                <span>cutoff · 1.2 kHz</span>
              </div>
              <div>
                <b>plugin_opened</b>
                <span>$session · 9f2c…</span>
              </div>
            </div>
          </div>
        </section>

        <section className={styles.proof} data-reveal>
          <div className={styles.proofPanel}>
            <span className={styles.proofTag}>BUILT WITH VSREACT</span>
            <a className={styles.proofTitle} href={STASH}>
              StashTrack runs its whole UI on this.
            </a>
            <p>{SHOWCASE_BODY}</p>
            <div className={styles.proofRow}>
              <a className={styles.proofCta} href={STASH}>
                OPEN STASHTRACK ↗
              </a>
            </div>
          </div>
        </section>

        <footer className={styles.foot}>
          <Link className={styles.footCta} href="/docs">
            START BUILDING →
          </Link>
          <p>
            VSReacT — N9 Records Technologies · MIT ·{' '}
            <Link className={styles.footMail} href="/docs">
              Documentation
            </Link>{' '}
            ·{' '}
            <a className={styles.footMail} href="mailto:vsreact-support@n9records.com">
              vsreact-support@n9records.com
            </a>
          </p>
        </footer>
      </main>
    </div>
  )
}
