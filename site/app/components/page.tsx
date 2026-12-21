'use client'

import { useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { Gallery, GallerySettings, usePreviewClock, Variants, type Group } from './Gallery'
import { clamp01, sf } from './gestures'
import { physical, KnobTwin, HWKnobTwin, SliderTwin, CrossfaderTwin } from './Dials'
import {
  ToggleTwin,
  CheckboxTwin,
  RadioTwin,
  SegmentedTwin,
  SelectTwin,
  NumberBoxTwin,
  InputTwin,
  ButtonTwin,
  TooltipTwin,
} from './Actions'
import { MeterTwin, Signal, RingTwin, OrbTwin, ProgressTwin, SpinnerTwin } from './Displays'
import { Pad, AdsrTwin, EqTwin, initialEnvelope, initialBands } from './Editors'
import {
  PianoTwin,
  SeqTwin,
  initialPattern,
  TabsTwin,
  DiscTwin,
  WheelsTwin,
  GenericEditorTwin,
} from './Performance'
import styles from './components.module.css'
import surface from './panels.module.css'
import controls from './actions.module.css'

const THEMES: [string, string][] = [
  ['inst', 'INSTRUMENT'],
  ['metal', 'STEALTH'],
  ['steel', 'STEEL'],
  ['carbon', 'EMBER'],
  ['std', 'STANDARD'],
  ['glass', 'ETHER'],
  ['neon', 'NEON'],
  ['bp', 'BLUEPRINT'],
]

function Tile({ theme, label, children }: { theme: string; label: string; children: ReactNode }) {
  const { theme: single, isolate } = useContext(GallerySettings)
  return (
    <div
      role="group"
      aria-label={label}
      className={styles.tile + ' ' + surface.skin}
      data-skin={theme}
      data-physical={physical(theme)}
    >
      <div className={styles.tileLabel}>
        {label}
        <button
          type="button"
          aria-label={single ? 'Compare all themes' : 'Isolate ' + label}
          title={single ? 'Compare all themes' : 'Isolate ' + label}
          onClick={(e) => isolate(single ? '' : theme, e.currentTarget)}
        >
          <svg
            aria-hidden
            viewBox="0 0 16 16"
            width="14"
            height="14"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          >
            <path
              d={
                single
                  ? 'M1 1h5v5H1zM10 1h5v5h-5zM1 10h5v5H1zM10 10h5v5h-5z'
                  : 'M9 2H14V7M14 2L9 7M7 14H2V9M2 14L7 9'
              }
            />
          </svg>
        </button>
      </div>
      <div className={styles.tilePreview}>{children}</div>
    </div>
  )
}

function AllThemes({ render }: { render: (theme: string) => ReactNode }) {
  const { theme } = useContext(GallerySettings)
  return (
    <Variants>
      {THEMES.filter(([key]) => !theme || key === theme).map(([key, label]) => (
        <Tile key={key} theme={key} label={label}>
          {render(key)}
        </Tile>
      ))}
    </Variants>
  )
}

function frame(tick: number) {
  // Round SVG coordinates for stable server and client rendering.
  const meterLevel = sf(0.55 + 0.4 * Math.abs(Math.sin(tick / 40)) * (0.6 + 0.4 * Math.sin(tick / 9)))
  const bars = Array.from({ length: 22 }, (_, i) =>
    sf(
      clamp01(
        0.25 + 0.7 * Math.abs(Math.sin(tick / 25 + i * 0.55)) * Math.abs(Math.sin(tick / 60 + i * 0.21)),
      ),
    ),
  )
  const wave = Array.from({ length: 100 }, (_, i) =>
    sf(
      (0.73 * Math.sin(i * 0.31 + tick * 0.057) + 0.23 * Math.sin(i * 0.85 + tick * 0.091)) *
        (0.64 + 0.36 * Math.cos(i * 0.16 + tick * 0.032)),
    ),
  )
  const progress = (tick % 300) / 300
  const seqStep = Math.floor(tick / 9) % 8
  return { tick, meterLevel, bars, wave, progress, seqStep }
}

function AnimatedThemes({
  render,
}: {
  render: (theme: string, state: ReturnType<typeof frame>) => ReactNode
}) {
  const { element, tick } = usePreviewClock()
  const values = frame(tick)
  return (
    <div ref={element}>
      <AllThemes render={(key) => render(key, values)} />
    </div>
  )
}

// Share values between finishes, but keep focus and pointer capture in each
// tile. A drag only re-renders the relevant family, even in the all view.
function EnvelopePreviews() {
  const envelope = useState(initialEnvelope)
  return <AllThemes render={() => <AdsrTwin envelope={envelope} />} />
}

function EqualizerPreviews() {
  const bands = useState(initialBands)
  const selected = useState(0)
  return <AllThemes render={() => <EqTwin bandState={bands} selection={selected} />} />
}

function SequencePreviews() {
  const pads = useState(initialPattern)
  return <AnimatedThemes render={(_, { seqStep }) => <SeqTwin pads={pads} step={seqStep} />} />
}

function PianoPreviews() {
  const note = useState<number | null>(null)
  return <AllThemes render={() => <PianoTwin noteState={note} />} />
}

function WheelPreviews() {
  const pitch = useState(0)
  const mod = useState(0.62)
  return <AllThemes render={() => <WheelsTwin pitchState={pitch} modState={mod} />} />
}

export default function ComponentsPage() {
  const [gain, setGain] = useState(0.7)
  const [hw, setHw] = useState(0.66)
  const [mix, setMix] = useState(0.6)
  const [level, setLevel] = useState(0.75)
  const [xfade, setXfade] = useState(0.5)
  const [bypass, setBypass] = useState(false)
  const [dither, setDither] = useState(false)
  const [oversample, setOversample] = useState(true)
  const [osMode, setOsMode] = useState(1)
  const [shape, setShape] = useState(1)
  const [mode, setMode] = useState(1)
  const [xy, setXy] = useState({ x: 0.6, y: 0.4 })
  const [bpm, setBpm] = useState(120)
  const [presetName, setPresetName] = useState('')
  const [clicks, setClicks] = useState(0)
  const [macro, setMacro] = useState({ x: 0.62, y: 0.55 })
  const [modalOpen, setModalOpen] = useState<string | null>(null)

  const dialog = useRef<HTMLDialogElement>(null)
  const opener = useRef<HTMLButtonElement | null>(null)
  useEffect(() => {
    if (modalOpen) dialog.current?.showModal()
  }, [modalOpen])

  const groups: Group[] = [
    {
      id: 'macro',
      label: 'Macro & pads',
      items: [
        {
          title: 'MacroPad',
          description: 'Drag horizontally and vertically to change two parameters at once.',
          code: `<ParamMacroPad paramX="granulation" paramY="deepFx" />`,
          docs: '/docs/components#control-macropad',
          preview: (
            <AnimatedThemes render={(t, { tick }) => <Pad value={macro} onChange={setMacro} tick={tick} />} />
          ),
        },
        {
          title: 'XYPad',
          description: 'Adjust cutoff and resonance together. Double-click to center both.',
          code: `<ParamXYPad paramX="cutoff" paramY="res" />`,
          docs: '/docs/components#control-xypad',
          preview: <AllThemes render={() => <Pad value={xy} onChange={setXy} />} />,
        },
      ],
    },
    {
      id: 'knobs',
      label: 'Knobs',
      items: [
        {
          title: 'Knob',
          description: 'Drag up for more gain. Double-click to return to the starting value.',
          code: `<ParamKnob paramId="gain" />`,
          docs: '/docs/components#control-knob',
          preview: <AllThemes render={(t) => <KnobTwin theme={t} value={gain} onChange={setGain} />} />,
        },
        {
          title: 'HardwareKnob',
          description: 'Set drive with a rotary control and a rim pointer.',
          code: `<ParamHardwareKnob paramId="drive" />`,
          docs: '/docs/components#control-hardwareknob',
          preview: <AllThemes render={(t) => <HWKnobTwin theme={t} value={hw} onChange={setHw} />} />,
        },
      ],
    },
    {
      id: 'sliders',
      label: 'Sliders & faders',
      items: [
        {
          title: 'Slider',
          description: 'Drag horizontally to set the mix. Double-click to center.',
          code: `<ParamSlider paramId="mix" />`,
          docs: '/docs/components#control-slider',
          preview: <AllThemes render={(t) => <SliderTwin theme={t} value={mix} onChange={setMix} />} />,
        },
        {
          title: 'Fader',
          description: 'Drag up to raise the output level.',
          code: `<ParamSlider paramId="level" vertical barThumb />`,
          docs: '/docs/components#control-slider',
          preview: (
            <AllThemes render={(t) => <SliderTwin theme={t} value={level} onChange={setLevel} vertical />} />
          ),
        },
        {
          title: 'Crossfader',
          description: 'Balance the dry and wet signals.',
          code: `<ParamCrossfader paramId="mix" />`,
          docs: '/docs/components#control-crossfader',
          preview: (
            <AllThemes render={(t) => <CrossfaderTwin theme={t} value={xfade} onChange={setXfade} />} />
          ),
        },
      ],
    },
    {
      id: 'switches',
      label: 'Switches',
      items: [
        {
          title: 'Toggle',
          description: 'Switch bypass on or off.',
          code: `<ParamToggle paramId="bypass" offLabel="OFF" onLabel="ON" />`,
          docs: '/docs/components#control-toggle',
          preview: <AllThemes render={(t) => <ToggleTwin theme={t} on={bypass} onChange={setBypass} />} />,
        },
        {
          title: 'Checkbox',
          description: 'Change independent settings such as oversampling.',
          code: `<ParamCheckbox paramId="oversample" />`,
          docs: '/docs/components#control-checkbox',
          preview: (
            <AllThemes
              render={() => (
                <CheckboxTwin
                  oversample={oversample}
                  setOversample={setOversample}
                  dither={dither}
                  setDither={setDither}
                />
              )}
            />
          ),
        },
        {
          title: 'RadioGroup',
          description: 'Choose one oversampling rate.',
          code: `<ParamRadioGroup horizontal paramId="os" options={['OFF', '2X', '4X']} />`,
          docs: '/docs/components#control-checkbox',
          preview: <AllThemes render={() => <RadioTwin index={osMode} onChange={setOsMode} />} />,
        },
      ],
    },
    {
      id: 'choices',
      label: 'Choices',
      items: [
        {
          title: 'Segmented',
          description: 'Choose a waveform for the oscillator.',
          code: `<ParamSegmented paramId="shape" options={['SIN', 'SAW', 'SQR']} />`,
          docs: '/docs/components#control-segmented',
          preview: <AllThemes render={() => <SegmentedTwin index={shape} onChange={setShape} />} />,
        },
        {
          title: 'Select',
          description: 'Select a processing mode from a short list.',
          code: `<ParamSelect paramId="mode" options={['CLEAN', 'TAPE', 'TUBE', 'FUZZ']} />`,
          docs: '/docs/components#control-select',
          preview: <AllThemes render={() => <SelectTwin index={mode} onChange={setMode} />} />,
        },
      ],
    },
    {
      id: 'fields',
      label: 'Fields & inputs',
      items: [
        {
          title: 'NumberBox',
          description: 'Drag up or down to set the tempo. Double-click to reset to 120 BPM.',
          code: `<NumberBox steppers value={bpm} defaultValue={120} min={40} max={240} onChange={setBpm} />`,
          docs: '/docs/components#control-numberbox',
          preview: <AllThemes render={() => <NumberBoxTwin value={bpm} onChange={setBpm} />} />,
        },
        {
          title: 'TextInput',
          description: 'Edit a preset name with native text selection and keyboard input.',
          code: `<TextInput className="w-[180] h-[36]" placeholder="Preset name…" />`,
          docs: '/docs/components#textinput',
          preview: <AllThemes render={() => <InputTwin text={presetName} setText={setPresetName} />} />,
        },
      ],
    },
    {
      id: 'buttons',
      label: 'Buttons',
      items: [
        {
          title: 'Button',
          description: `Apply or reset a setting. Total presses across themes ${clicks}.`,
          code: `<Button label="APPLY" variant="solid" onClick={apply} />`,
          docs: '/docs/components#control-button',
          preview: <AllThemes render={() => <ButtonTwin onClick={() => setClicks((c) => c + 1)} />} />,
        },
      ],
    },
    {
      id: 'visualizers',
      label: 'Meters & visualizers',
      items: [
        {
          title: 'Meter',
          description: 'Follow the signal level and its recent peak.',
          code: `<Meter value={level} display="panel" label="OUT" />`,
          docs: '/docs/components#control-meter',
          preview: (
            <AnimatedThemes
              render={(t, { tick, meterLevel }) => <MeterTwin theme={t} level={meterLevel} tick={tick} />}
            />
          ),
        },
        {
          title: 'Bars',
          description: 'Compare the levels of individual frequency bands.',
          code: `<Bars values={spectrum} />`,
          docs: '/docs/components#control-bars',
          preview: <AnimatedThemes render={(t, { bars }) => <Signal bars={bars} />} />,
        },
        {
          title: 'Waveform',
          description: 'See a rolling history of signal amplitude.',
          code: `<Waveform values={useRollingBuffer(level)} />`,
          docs: '/docs/components#control-waveform',
          preview: <AnimatedThemes render={(t, { wave }) => <Signal wave={wave} />} />,
        },
        {
          title: 'EQCurve',
          description:
            'Move a band to change its frequency and gain. Scroll over the selected band to adjust Q.',
          code: `<EQCurve bands={bands} onChange={setBand} />`,
          docs: '/docs/components#control-eqcurve',
          preview: <EqualizerPreviews />,
        },
        {
          title: 'RingMeter',
          description: 'Read the level on a circular scale.',
          code: `<RingMeter value={level} format={formatPercent} />`,
          docs: '/docs/components#control-ringmeter',
          preview: (
            <AnimatedThemes render={(t, { meterLevel }) => <RingTwin theme={t} level={meterLevel} />} />
          ),
        },
        {
          title: 'PulseOrb',
          description: 'Watch the signal level change the size and brightness.',
          code: `<PulseOrb value={level} />`,
          docs: '/docs/components#control-pulseorb',
          preview: (
            <AnimatedThemes
              render={(t, { tick, meterLevel }) => <OrbTwin theme={t} level={meterLevel} tick={tick} />}
            />
          ),
        },
      ],
    },
    {
      id: 'feedback',
      label: 'Feedback',
      items: [
        {
          title: 'ProgressBar',
          description: 'Show progress through a download or render.',
          code: `<ProgressBar value={ratio} showPercent />`,
          docs: '/docs/components#control-progressbar',
          preview: <AnimatedThemes render={(t, { progress }) => <ProgressTwin value={progress} />} />,
        },
        {
          title: 'Spinner',
          description: 'Indicate an operation with no known duration.',
          code: `<Spinner size={28} />`,
          docs: '/docs/components#control-progressbar',
          preview: <AllThemes render={(t) => <SpinnerTwin />} />,
        },
      ],
    },
    {
      id: 'perform',
      label: 'Perform',
      items: [
        {
          title: 'PianoKeyboard',
          description: 'Press and slide across keys to play notes. Use the arrows and Space with a keyboard.',
          code: `<PianoKeyboard octaves={1} onNoteOn={play} onNoteOff={stop} />`,
          docs: '/docs/components#control-pianokeyboard',
          preview: <PianoPreviews />,
        },
        {
          title: 'StepSequencer',
          description: 'Toggle steps with a click or Space. Move between cells with the arrow keys.',
          code: `<StepSequencer pattern={pattern} playhead={step} onToggle={flip} />`,
          docs: '/docs/components#control-stepsequencer',
          preview: <SequencePreviews />,
        },
        {
          title: 'ADSREnvelope',
          description: 'Shape the attack, decay, sustain and release of a note.',
          code: `<ParamADSREnvelope attackId="a" decayId="d" sustainId="s" releaseId="r" />`,
          docs: '/docs/components#control-adsrenvelope',
          preview: <EnvelopePreviews />,
        },
        {
          title: 'PitchBend / ModWheel',
          description: 'Pitch returns to center on release. Modulation holds its value.',
          code: `<><PitchBend onChange={bend} />  <ParamModWheel paramId="mod" /></>`,
          docs: '/docs/components#control-pitchbend',
          preview: <WheelPreviews />,
        },
      ],
    },
    {
      id: 'structure',
      label: 'Structure',
      items: [
        {
          title: 'Tabs',
          description: 'Switch between instrument panels.',
          code: `<Tabs labels={['MAIN', 'FX', 'MOD']}>{panels}</Tabs>`,
          docs: '/docs/components#control-tabs',
          preview: <AllThemes render={(t) => <TabsTwin theme={t} />} />,
        },
        {
          title: 'Disclosure',
          description: 'Expand a section to show advanced settings.',
          code: `<Disclosure title="ADVANCED">{rows}</Disclosure>`,
          docs: '/docs/components#control-tabs',
          preview: <AllThemes render={(t) => <DiscTwin theme={t} />} />,
        },
      ],
    },
    {
      id: 'overlays',
      label: 'Overlays & editors',
      items: [
        {
          title: 'Tooltip',
          description: 'Hover or focus the control to see a hint.',
          code: `<Tooltip label="Resets to 0 dB">{content}</Tooltip>`,
          docs: '/docs/components#control-tooltip',
          preview: <AllThemes render={() => <TooltipTwin />} />,
        },
        {
          title: 'Modal',
          description: 'Open a dialog, then press Escape or click outside to dismiss it.',
          code: `<Modal open onClose={close} title="ABOUT">{content}</Modal>`,
          docs: '/docs/components#control-modal',
          preview: (
            <AllThemes
              render={(t) => (
                <button
                  type="button"
                  className={controls.key}
                  aria-haspopup="dialog"
                  onClick={(e) => {
                    opener.current = e.currentTarget
                    setModalOpen(t)
                  }}
                >
                  OPEN MODAL
                </button>
              )}
            />
          ),
        },
        {
          title: 'GenericEditor',
          description: 'Try a complete editor generated from host parameters.',
          code: `render(<GenericEditor />)`,
          docs: '/docs/components#control-genericeditor',
          preview: (
            <AllThemes
              render={(t) => (
                <GenericEditorTwin
                  theme={t}
                  params={
                    [
                      ['GAIN', gain, setGain],
                      ['MIX', mix, setMix],
                      ['LEVEL', level, setLevel],
                    ] as Array<[string, number, (v: number) => void]>
                  }
                />
              )}
            />
          ),
        },
      ],
    },
  ]

  return (
    <Gallery groups={groups} themes={THEMES}>
      <dialog
        ref={dialog}
        aria-label="About"
        className={styles.dialog}
        onClick={(event) => {
          if (event.target === event.currentTarget) dialog.current?.close()
        }}
        onClose={() => {
          setModalOpen(null)
          opener.current?.focus({ preventScroll: true })
        }}
      >
        {modalOpen && (
          <div
            className={styles.tile + ' ' + surface.skin}
            data-skin={modalOpen}
            data-physical={physical(modalOpen)}
          >
            <div className={styles.tileLabel}>VSReacT</div>
            <h3>About this editor</h3>
            <p>
              Use the arrow keys to adjust a focused knob. Hold Shift for finer changes. Double-click to
              reset.
            </p>
            <button
              type="button"
              className={controls.key}
              data-primary
              onClick={() => dialog.current?.close()}
            >
              Close
            </button>
          </div>
        )}
      </dialog>
    </Gallery>
  )
}
