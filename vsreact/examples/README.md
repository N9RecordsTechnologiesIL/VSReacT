# VSReacT examples

Each example is a standalone CMake project whose UI is written in React
with the SDK's stock components. See the
[component gallery](https://vsreact.n9records.com/components).
For the six DSP examples, use the following build steps.

```sh
cd <example>/ui && bun install && bun run build   # the UI bundle
cmake -S <example> -B <example>/build-vs -G "Visual Studio 17 2022" -A x64 -DJUCE_SOURCE_DIR=/path/to/JUCE
cmake --build <example>/build-vs --target <Name>Example_Standalone --config Release
```

Dev builds watch the bundle file — edit `ui/src/main.tsx`, run
`bun run build`, and the plugin hot-reloads.

On Windows, `tools/launch-examples.ps1` (from the repo root) launches the
built standalones and parks each window at a known on-screen position —
JUCE restores saved window coordinates, which can leave an editor
off-screen.

| Example | Shows off | Analytics |
| --- | --- | --- |
| **[showcase](showcase/README.md)** | All 32 native control families and eight switchable themes. The gain and pan controls write host parameters. | None |
| **gain** | Start here. Two `instrument` knobs show gain in dB and pan around center. Double-click a knob to restore its default or use Reset both. | — |
| **delay** | Four copper-trimmed `ember` knobs, a recessed LED delay display and a rocker switch with a status light. Stereo delay with a one-pole LP in the feedback path. | — |
| **drums** | A 16-step, three-track `StepSequencer` with keyboard editing, playhead, transport, level and output meter. Try Clear, Undo and Default pattern. The processor keeps the pattern when you reopen the editor and saves it with the project. | None — core SDK alone. |
| **channel** | A live `EQCurve` with draggable band handles bound to real APVTS bands — the same RBJ biquad math runs in C++ and in the display — `steel` knobs, gain-reduction and output `Meter`s on a 30Hz native feed, and a `Disclosure` fold. | Light: sessions + screens. |
| **synth** | The component showcase: `PianoKeyboard` playing through `native.call`, the `ParamADSREnvelope` editor, both wheels, a `RingMeter` riding native events. 8 sine voices in C++. | Full `@vsreact/posthog`: sessions, parameter analytics, screens, error boundary. |
| **compressor** | Scaffolded with `create-vsreact` and grown — what the starter becomes. A soft-knee transfer curve drawn with `Svg`/`SvgPath` from the live parameter values, using the same gain-computer formula the audio thread runs. Seven `neon` dials sit below three live meters. Feed-forward peak compressor in C++. | None — core SDK alone. |
| **[magenta-realtime-3](magenta-realtime-3/README.md)** | Live audio-to-audio accompaniment with Google's Magenta RealTime 3, a React editor, and a separate model runtime. Follow its build and model setup guide. | None |

## Building a panel from the shared controls

Choose a native preset before rendering and override individual colors if needed.

```tsx
import { configureTheme, render, ThemePanel, ParamKnob } from "@vsreact/core"
import { steel } from "@vsreact/core/themes"

configureTheme({ preset: steel })
render(<ThemePanel className="items-center justify-center">
  <ParamKnob paramId="gain" size={112} />
</ThemePanel>)
```

PlainGain uses `instrument`, DirtyDelay uses `ember`, CleanStrip uses `steel`,
DrumDeck uses `stealth`, the synth uses `ether`, the compressor uses `neon`
and Magenta uses `blueprint` with a custom palette. Showcase includes all
of those and `standard`. A direct `finish` import from `@vsreact/core/hardware`
can override a single control.

To try a new plugin against this checkout, build the core types and run
the scaffolder from the repository root.

```sh
(cd vsreact/js && bun run build:dist)
node vsreact/create/index.mjs my-plugin --yes --local-sdk --theme standard
```

The local option copies the SDK into `ui/vendor` and points CMake at this
checkout. Omit it when using a published SDK that provides the themes export.

To rebuild the artwork, run `blender --factory-startup -b -t 3 --python tools/render-controls.py`
with Blender 4.5, then `node tools/pack-controls.mjs` from the repository root.
The generated artwork is included in the repository.

### Patterns in the examples

- **Math lives in its own module.** `parameters.ts`, `sequencer.ts`,
  `compressor.ts` are pure and portable — unit-testable without a plugin
  around them.
- **Native units come from the host.** `normalizedToNatural(p.value, p)`
  derives dB/Hz/ms from the APVTS range riding on the handle, so nothing
  in TS restates a min, max or skew.
- **Meters live in leaves.** The 30Hz native feed subscribes in a leaf
  component (memoized where it fans out), so a meter tick never
  re-renders knobs or displays.
- **Custom fonts are assets.** drums and channel register an OTF with
  `registerFont` and set readouts in it — inlined as a data URI at build
  time, since a plugin has no file server to fetch from (each
  `ui/build.ts` calls the shared `js/src/tools/buildExampleUi.ts`).

## Prefer pixel-exact designer art instead?

That workflow — ship the designer's render as a full-panel plate, lay
invisible hit zones over it, cover the moving parts — is documented at
[/docs/reference-art](https://vsreact.n9records.com/docs/reference-art)
and is how [StashTrack](https://github.com/N9RecordsTechnologiesIL/StashTrack)
ships in production. These examples were built that way before 0.0.33
(`git log` has the plate versions) and moved to components so the thing
most people build first has a copyable starting point.

`tests/ExampleBundleTests.cpp` loads, lays out and paints each built UI
bundle at its editor size, including the compressor at its minimum size.
Set `VSREACT_SNAPSHOT_DIR` to an absolute directory to save PNGs.
`ExampleInteractionTests.cpp` drags knobs and checks the host gestures
and parameter writes. It also tests editing, undo and project state in
the drum sequencer. Build the UI bundles first. Missing bundles are skipped.
