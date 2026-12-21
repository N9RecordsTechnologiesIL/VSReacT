# VSReacT Showcase

This stereo gain and pan effect embeds the component library in a native JUCE
editor. The Windows VST3 bundle and standalone app run without the checkout,
a browser or a development server. Pick a finish on the top row to restyle the
current page. The current controls keep their values during a theme change.

| Page | What to try |
| --- | --- |
| Controls | Turn the two dials, drag the fader and crossfader, or adjust both host parameters with the XY and macro pads. Hold Shift while dragging for finer adjustments. |
| Switches | Toggle the power lamp, change a waveform, pick a mode, step the clock and type a name. Reset restores the local controls. |
| Displays | Drag the level slider and EQ nodes. The meters, spectrum and waveform show sample values. Toggle Animate to pause the orb and spinner. |
| Perform | Play the keyboard, edit the eight-step pattern, shape the envelope and move both wheels. These local controls send no MIDI and generate no audio. |
| Panels | Change tabs, expand the settings, open a modal and try a tooltip. The generic editor reads the plugin's live parameter list. |

Only the active page mounts. Gain and pan are automated, saved host parameters.
The other examples reset when you leave their page. The style and selected page
are local to the editor. Double-click a dial to return to the parameter default.

## Use a family in your plugin

The [editor source](ui/src/main.tsx) has working code for every row. Import
controls from `@vsreact/core` and a finish from `@vsreact/core/themes`. See
[the starter commands](../README.md#building-a-panel-from-the-shared-controls)
to build against this checkout.

| Showcase page | Native controls | Connecting the plugin |
| --- | --- | --- |
| Controls | `Knob`, `HardwareKnob`, `Slider`, vertical `Slider` (fader), `Crossfader`, `MacroPad`, `XYPad` | Use the `Param` versions with `paramId`. Both pads take `paramX` and `paramY`. |
| Switches | `Toggle`, `Checkbox`, `RadioGroup`, `Segmented`, `Select`, `NumberBox`, `TextInput`, `Button` | The first six have `Param` versions. Use text and button callbacks for naming and actions. |
| Displays | `Meter`, `RingMeter`, `Bars`, `Waveform`, `EQCurve`, `PulseOrb`, `ProgressBar`, `Spinner` | Replace the sample arrays and levels with processor data. See [Channel](../channel/ui/src/main.tsx) for live metering. |
| Perform | `PianoKeyboard`, `StepSequencer`, `ADSREnvelope`, `PitchBend` and `ModWheel` | Wire note and pattern callbacks to your processor. See [Drums](../drums/ui/src/main.tsx) and [Synth](../synth/ui/src/main.tsx). The envelope and wheels have `Param` versions. |
| Panels | `Tabs`, `Disclosure`, `Tooltip`, `Modal`, `GenericEditor` | Use local state for navigation and overlays. `GenericEditor` discovers parameters through the native bridge. |

Use a parameter ID from your processor's layout, such as `gain` in this example.
For editor-only state, use the underlying control with its value and callbacks.

## Build

Run from this directory after installing the repository workspaces. Build the
UI first and repeat the CMake build after changing it. Use the local path to JUCE.

```sh
cd ui
bun run build
cd ..
cmake -S . -B build-vs -DJUCE_SOURCE_DIR=/path/to/JUCE
cmake --build build-vs --config Release --target ShowcaseExample_VST3 ShowcaseExample_Standalone
```

Output appears in `build-vs/ShowcaseExample_artefacts`. Copy the entire
`.vst3` bundle when moving the effect. The build leaves system plugin folders
untouched.

## Verification

Build the repository's `ci` target. The native `ShowcaseTests` suite loads
the real bundle, clicks all 8 theme buttons and 5 page buttons, checks that the
page and theme change, and paints each combination. Set `VSREACT_SNAPSHOT_DIR`
to an absolute directory to save 40 PNGs under `showcase/`. JUCE overlays its
native text editor on the field at runtime, so an offscreen image shows only its
background. The Windows smoke host in `tools/vst3-smoke.cpp` can load the built
plugin and verify editor attachment and stereo processing.
