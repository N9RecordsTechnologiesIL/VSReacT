import type { Metadata } from 'next'
import Link from 'next/link'
import styles from '../docs.module.css'
import { Code, Crumbs, Pager } from '../ui'

export const metadata: Metadata = {
  title: 'Components',
  description:
    'The five VSReacT primitives: View, Text, Image, TextInput, and the NativeView escape hatch.',
}

export default function Page() {
  return (
    <article className={styles.article}>
      <Crumbs slug="components" />
      <h1>Components</h1>
      <p className={styles.lead}>
        Five primitives cover the render surface. All of them accept <code>className</code>,{' '}
        <code>style</code>, and the pointer props listed in{' '}
        <Link href="/docs/events">Events &amp; gestures</Link>.
      </p>

      <h2 id="view">&lt;View&gt;</h2>
      <p>
        The flexbox container — the <code>div</code> of VSReacT. Backgrounds, borders,
        rounded corners, shadows, opacity, scroll containers, and knob arcs are all drawn on
        Views.
      </p>
      <Code title="TSX">{`<View className="flex-1 flex-row items-center gap-4 p-6
                 bg-zinc-900 rounded-xl border hover:bg-zinc-800">
  {children}
</View>`}</Code>

      <h2 id="text">&lt;Text&gt;</h2>
      <p>
        Draws strings and numbers. Font size, weight, family (<code>font-mono</code>),
        letter-spacing, line-height, alignment, and color come from classes or{' '}
        <code>style</code>. Text nodes measure themselves into the Yoga layout, so a{' '}
        <code>Text</code> sizes its container like you expect.
      </p>
      <Code title="TSX">{`<Text className="text-2xl font-bold tracking-tight text-center">
  {gainDb.toFixed(1)} dB
</Text>`}</Code>
      <p>
        Text is <strong>not selectable by default</strong> — plugin UIs are controls, and
        stray drags shouldn&apos;t highlight labels. Opt a node in with{' '}
        <code>selectable</code> (or the <code>select-text</code> class): drag selects,
        double-click grabs a word, <kbd>Ctrl/Cmd+C</kbd> copies the visible text,{' '}
        <kbd>Escape</kbd> or clicking away clears. The highlight colour is themeable via
        the <code>selectionColor</code> style key. Selection is per-node (one Text at a
        time) and skips <code>truncate</code>/<code>line-clamp</code> text.
      </p>
      <Code title="TSX">{`<Text selectable className="font-mono text-[11] text-zinc-400">
  {presetUrl}
</Text>`}</Code>

      <h2 id="image">&lt;Image src&gt;</h2>
      <p>
        Paints an image from a file path or a base64 <code>data:</code> URI (since 0.0.18),
        scaled to its layout box. Formats: PNG, JPEG, GIF, BMP via JUCE&apos;s built-ins,
        and <strong>WebP since 0.0.26</strong> (lossy VP8, lossless VP8L, alpha — decoded
        by a vendored libwebp; animated WebP shows its primary frame only). Plugin editors
        are fixed-size, so export assets at the exact pixels you draw them at — a 1:1 blit
        always beats runtime rescaling. Since 0.0.23: <code>objectFit</code> (<code>&quot;contain&quot;</code>{' '}
        default, <code>&quot;cover&quot;</code> clips overflow, <code>&quot;fill&quot;</code>{' '}
        stretches — or the <code>object-*</code> classes) and <code>tintColor</code>, which
        fills the image&apos;s alpha with a solid colour — one white icon PNG, any accent.
      </p>
      <Code title="TSX">{`<Image src={logoDataUri} className="w-24 h-24 rounded-full" />`}</Code>
      <p>
        For large assets — a full-panel reference-art plate is easily a multi-megabyte
        data URI — intern the image once with <code>registerImage(src)</code> (since
        0.0.28). It decodes natively, keeps the bitmap on the C++ side, and returns a
        short <code>&quot;img:N&quot;</code> handle to use as the <code>src</code>, so the
        bridge never carries the pixels again. Idempotent per source string, same shape
        as <code>registerFont</code>, and it degrades to returning the raw src on an
        older native side.
      </p>
      <Code title="TSX">{`import { registerImage } from "@vsreact/core";

const plate = registerImage(assets["plate.webp"]); // once, at module scope
// then: <Image src={plate} style={{ objectFit: "fill" }} />`}</Code>

      <h2 id="svg">&lt;Svg&gt; + &lt;SvgPath&gt; (since 0.0.24)</h2>
      <p>
        Native vector paths. <code>&lt;Svg viewBox&gt;</code> lays out like a View and
        scales its <code>&lt;SvgPath&gt;</code> children from viewBox space onto the frame;
        each path takes SVG <code>d</code> data (parsed once, cached), <code>fill</code>{' '}
        (SVG&apos;s default black, <code>&quot;none&quot;</code> to skip),{' '}
        <code>stroke</code>/<code>strokeWidth</code> (viewBox units — scales like SVG),{' '}
        <code>strokeCap/strokeJoin</code>, <code>strokeDash</code>, and{' '}
        <code>fillRule</code>. Web icon sets port directly — rename the attributes and
        paste the <code>d</code>:
      </p>
      <Code title="a lucide icon, verbatim">{`<Svg viewBox="0 0 24 24" className="w-6 h-6">
  <SvgPath d="M12 2 L2 7 v10 l10 5 10-5 V7 Z" fill="none" stroke="#C6F135" strokeWidth={2} strokeJoin="round" />
</Svg>`}</Code>

      <h2 id="textinput">&lt;TextInput&gt;</h2>
      <p>
        A real, chrome-stripped <code>juce::TextEditor</code> positioned by Yoga — real
        caret, selection, and IME, while VSReacT paints the box, border, and focus ring
        around it.
      </p>
      <table className={styles.table}>
        <thead>
          <tr>
            <th>PROP</th>
            <th>TYPE</th>
            <th>NOTES</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <code>value</code> / <code>defaultValue</code>
            </td>
            <td>string</td>
            <td>Controlled or uncontrolled, exactly like the DOM.</td>
          </tr>
          <tr>
            <td>
              <code>placeholder</code>
            </td>
            <td>string</td>
            <td>
              Color via the <code>placeholderColor</code> style key.
            </td>
          </tr>
          <tr>
            <td>
              <code>disabled</code>
            </td>
            <td>boolean</td>
            <td>Blocks focus and input.</td>
          </tr>
          <tr>
            <td>
              <code>onChange</code> / <code>onSubmit</code>
            </td>
            <td>(value: string) =&gt; void</td>
            <td>Submit fires on Enter.</td>
          </tr>
          <tr>
            <td>
              <code>onFocus</code> / <code>onBlur</code>
            </td>
            <td>() =&gt; void</td>
            <td>
              Pair with <code>focus:</code> class variants for focus rings.
            </td>
          </tr>
        </tbody>
      </table>
      <Code title="TSX">{`<TextInput
  placeholder="Paste a link…"
  className="w-full p-3 rounded-lg bg-zinc-900 border
             focus:border-lime-400"
  style={{ caretColor: "#C6F135", placeholderColor: "#6b7280" }}
  onSubmit={(url) => native.call("download:start", { url })}
/>`}</Code>

      <h2 id="controls">Built-in controls</h2>
      <p>
        The gallery previews each control in eight themes. Use the plain components for local
        state or a <code>Param*</code> component to bind a control to a host parameter. See{' '}
        <Link href="/docs/parameters">Audio parameters</Link>.
      </p>
      <h3 id="native-themes">Native themes</h3>
      <p>
        Choose a preset before calling <code>render</code>. All 32 control families use
        the same native theme, including menus, dialogs, editable fields, meters and keyboards.
        The eight exports are <code>instrument</code>, <code>stealth</code>, <code>steel</code>,{' '}
        <code>ember</code>, <code>standard</code>, <code>ether</code>, <code>neon</code> and{' '}
        <code>blueprint</code>. Import only the themes you use. The first four include rendered hardware.
      </p>
      <Code title="Native plugin editor">{`import { configureTheme, render, ThemePanel, ParamKnob, ParamSlider } from "@vsreact/core"
import { steel } from "@vsreact/core/themes"

configureTheme({ preset: steel })
render(
  <ThemePanel className="flex-row items-center justify-center gap-6">
    <ParamKnob paramId="gain" size={112} />
    <ParamSlider paramId="pan" width={160} />
  </ThemePanel>
)`}</Code>
      <p>
        A preset resets the editor palette. Pass <code>colors</code> alongside it for custom tokens.
        For live changes, call <code>configureTheme</code> from the selection handler and update
        React state to render the editor again. The Showcase plugin in <code>vsreact/examples/showcase</code>
        demonstrates all eight presets. Use an SDK build with the <code>/themes</code> export.
      </p>
      <h3 id="hardware-finishes">Hardware finishes</h3>
      <p>
        For a machined dial, lever, rocker or fader, import <code>instrument</code>,{' '}
        <code>stealth</code>, <code>steel</code> or <code>ember</code> from{' '}
        <code>@vsreact/core/hardware</code>. Pass it as <code>finish</code> to{' '}
        <code>Knob</code>, <code>HardwareKnob</code>, <code>Slider</code>,{' '}
        <code>Crossfader</code>, <code>Toggle</code> or their parameter bindings.
        The plugin bundles the artwork and the native renderer moves the pointer, handle or switch.
        A finish takes precedence over a knob’s <code>variant</code>.
      </p>
      <Code title="Hardware controls">{`import { ParamKnob, ParamToggle, ParamSlider } from "@vsreact/core"
import { instrument, steel } from "@vsreact/core/hardware"

function Panel() {
  return <>
    <ParamKnob paramId="gain" size={112} finish={steel} />
    <ParamToggle paramId="bypass" size={34} finish={instrument} />
    <ParamSlider paramId="level" vertical finish={steel} />
  </>
}`}</Code>
      <p>
        Isolate any theme in the <Link href="/components#knobs">gallery</Link> to copy the matching
        preset setup. The hardware import above lets you change a single control independently.
      </p>
      <table className={`${styles.table} ${styles.controlTable}`}>
        <thead>
          <tr>
            <th>CONTROL</th>
            <th>FOR</th>
            <th>NOTES</th>
          </tr>
        </thead>
        <tbody>
          <tr id="control-knob">
            <td>
              <code>&lt;Knob&gt;</code>
            </td>
            <td>Continuous values</td>
            <td>
              Natively painted arc, vertical drag, wheel nudge, double-click reset to{' '}
              <code>defaultValue</code>; <code>bipolar</code> sweeps from 12 o’clock for
              pan-style params. The built-in <code>variant</code> choices include <code>arc</code>{' '}
              (default), <code>instrument</code>, <code>gauge</code>, <code>metal</code>,{' '}
              <code>steel</code>, <code>glass</code>, <code>chickenhead</code>,{' '}
              <code>neon</code>, <code>blueprint</code> — same gestures on every face.
            </td>
          </tr>
          <tr id="control-slider">
            <td>
              <code>&lt;Slider&gt;</code>
            </td>
            <td>Continuous values</td>
            <td>
              Horizontal by default; <code>vertical</code> makes it a fader (drag up for
              more, fill rises from the bottom).
            </td>
          </tr>
          <tr id="control-toggle">
            <td>
              <code>&lt;Toggle&gt;</code>
            </td>
            <td>Bypass, on/off, A/B</td>
            <td>Spring-animated thumb; click to flip.</td>
          </tr>
          <tr id="control-xypad">
            <td>
              <code>&lt;XYPad&gt;</code>
            </td>
            <td>Two values at once</td>
            <td>
              2D drag pad with crosshair — cutoff/resonance, pan/depth. <code>y = 1</code> is
              the top.
            </td>
          </tr>
          <tr id="control-segmented">
            <td>
              <code>&lt;Segmented&gt;</code>
            </td>
            <td>Exclusive choices</td>
            <td>A row of options — oscillator shapes, filter modes.</td>
          </tr>
          <tr id="control-select">
            <td>
              <code>&lt;Select&gt;</code>
            </td>
            <td>Long choice lists</td>
            <td>
              The menu opens above or below the trigger to fit the editor. Long lists scroll
              inside <code>maxMenuHeight</code>. Use the arrows to browse, Enter to confirm
              and Escape to cancel.
            </td>
          </tr>
          <tr id="control-meter">
            <td>
              <code>&lt;Meter&gt;</code>
            </td>
            <td>Levels</td>
            <td>
              Hot zone + peak-hold line with decay; feed it 0..1 values (typically pushed
              from C++ via <code>useNativeEvent</code>).
            </td>
          </tr>
          <tr id="control-genericeditor">
            <td>
              <code>&lt;GenericEditor&gt;</code>
            </td>
            <td>Whole plugins</td>
            <td>One knob per APVTS parameter — a complete UI in one line.</td>
          </tr>
          <tr id="control-macropad">
            <td>
              <code>&lt;MacroPad&gt;</code>
            </td>
            <td>Centerpiece macros</td>
            <td>
              A circular 2D pad with value-reactive concentric rings — x spreads them, y
              drives intensity. <code>ParamMacroPad</code> drives two host parameters from
              one drag.
            </td>
          </tr>
          <tr id="control-hardwareknob">
            <td>
              <code>&lt;HardwareKnob&gt;</code>
            </td>
            <td>Hardware feel</td>
            <td>
              Skeuomorphic cap with a glowing pointer notch at the rim and a faint tick
              track; same DAW gestures as <code>Knob</code>.
            </td>
          </tr>
          <tr id="control-crossfader">
            <td>
              <code>&lt;Crossfader&gt;</code>
            </td>
            <td>Mix controls</td>
            <td>
              The DRY/WET strip — wide track, grippy rectangular handle, double-click
              recenters.
            </td>
          </tr>
          <tr id="control-pulseorb">
            <td>
              <code>&lt;PulseOrb&gt;</code>
            </td>
            <td>Presence</td>
            <td>
              A value-reactive orb: glowing core with echo rings that emit faster and
              brighter as the level rises.
            </td>
          </tr>
          <tr id="control-numberbox">
            <td>
              <code>&lt;NumberBox&gt;</code>
            </td>
            <td>Fine values</td>
            <td>
              The draggable number — BPM, ms, semitones. Drag, wheel-step, double-click
              reset; <code>ParamNumberBox</code> shows the host’s formatted text.
            </td>
          </tr>
          <tr id="control-checkbox">
            <td>
              <code>&lt;Checkbox&gt;</code> / <code>&lt;RadioGroup&gt;</code>
            </td>
            <td>Settings panels</td>
            <td>
              Checkbox rows and vertical exclusive options; <code>Param</code> twins map
              bool and choice parameters.
            </td>
          </tr>
          <tr id="control-progressbar">
            <td>
              <code>&lt;ProgressBar&gt;</code> / <code>&lt;Spinner&gt;</code>
            </td>
            <td>Feedback</td>
            <td>
              Determinate progress with optional percent (or an <code>indeterminate</code>{' '}
              sweep); indeterminate spinner painted with the native arc keys.
            </td>
          </tr>
          <tr id="control-pianokeyboard">
            <td>
              <code>&lt;PianoKeyboard&gt;</code>
            </td>
            <td>Performance</td>
            <td>
              The playable keyboard — note-on on press, note-off on release, glissando by
              dragging across keys; <code>heldNotes</code> paints host MIDI in.
            </td>
          </tr>
          <tr id="control-stepsequencer">
            <td>
              <code>&lt;StepSequencer&gt;</code>
            </td>
            <td>Patterns</td>
            <td>
              The rows × steps grid: click cells on and off, downbeat tinting, a playhead
              column the host drives. Fully controlled.
            </td>
          </tr>
          <tr id="control-adsrenvelope">
            <td>
              <code>&lt;ADSREnvelope&gt;</code>
            </td>
            <td>Envelopes</td>
            <td>
              The four-corner envelope editor — drag the attack peak, the decay/sustain
              corner, and the release corner; <code>ParamADSREnvelope</code> drives four
              host parameters.
            </td>
          </tr>
          <tr id="control-pitchbend">
            <td>
              <code>&lt;PitchBend&gt;</code> / <code>&lt;ModWheel&gt;</code>
            </td>
            <td>Wheels</td>
            <td>
              The performance wheels: pitch springs back to center on release, mod stays
              where you leave it; <code>Param</code> twins for both.
            </td>
          </tr>
          <tr id="control-tabs">
            <td>
              <code>&lt;Tabs&gt;</code> / <code>&lt;Disclosure&gt;</code>
            </td>
            <td>Structure</td>
            <td>
              The page switcher with an underline tab bar, and the collapsible settings row —
              both controlled or uncontrolled.
            </td>
          </tr>
          <tr id="control-eqcurve">
            <td>
              <code>&lt;EQCurve&gt;</code>
            </td>
            <td>Filters</td>
            <td>
              The real summed biquad response (RBJ cookbook) with a draggable node per band —
              drag for freq/gain, wheel for Q. Pure math exported.
            </td>
          </tr>
          <tr id="control-ringmeter">
            <td>
              <code>&lt;RingMeter&gt;</code>
            </td>
            <td>Levels</td>
            <td>
              A circular level meter on the native arc keys: hot zone, optional center
              readout via <code>format</code>.
            </td>
          </tr>
          <tr id="control-button">
            <td>
              <code>&lt;Button&gt;</code>
            </td>
            <td>Actions</td>
            <td>
              solid / outline / ghost variants, three sizes, hover/active baked in.
            </td>
          </tr>
          <tr id="control-bars">
            <td>
              <code>&lt;Bars&gt;</code>
            </td>
            <td>Spectra</td>
            <td>
              Bottom-anchored bar visualizer with a hot zone — one bar per array entry.
            </td>
          </tr>
          <tr id="control-waveform">
            <td>
              <code>&lt;Waveform&gt;</code>
            </td>
            <td>Waveforms &amp; envelopes</td>
            <td>
              Centre-mirrored bars; pair with <code>useRollingBuffer</code> for scrolling
              history.
            </td>
          </tr>
          <tr id="control-tooltip">
            <td>
              <code>&lt;Tooltip&gt;</code>
            </td>
            <td>Hover help</td>
            <td>
              Wrap a control to show a hint after <code>delayMs</code>. The tip moves above the control near the bottom edge.
            </td>
          </tr>
          <tr id="control-modal">
            <td>
              <code>&lt;Modal&gt;</code>
            </td>
            <td>Dialogs</td>
            <td>
              A centered panel that keeps Tab inside. Escape or a click on the backdrop calls <code>onClose</code>.
            </td>
          </tr>
        </tbody>
      </table>
      <Code title="TSX">{`<Toggle on={bypassed} label="BYPASS" onChange={setBypassed} />
<Slider vertical height={140} value={mix} onChange={setMix} />
<XYPad x={cutoff} y={resonance} onChange={(x, y) => { setCutoff(x); setResonance(y); }} />
<Segmented options={["SINE", "SAW", "SQR"]} index={shape} onChange={setShape} />

function OutputMeter() {
  const [level, setLevel] = useState(0);
  useNativeEvent("meter", (m) => setLevel(m.level));
  return <Meter value={level} length={140} label="OUT" />;
}

<Tooltip label="Double-click resets to 0 dB">
  <ParamKnob paramId="gain" />
</Tooltip>

<Modal open={showAbout} onClose={() => setShowAbout(false)} title="ABOUT">
  <Text className="text-[12] text-zinc-400">MyPlugin 1.0 — built with VSReacT.</Text>
</Modal>`}</Code>

      <h2 id="nativeview">&lt;NativeView nativeId&gt;</h2>
      <p>
        The escape hatch: mounts any <code>juce::Component</code> you registered in the{' '}
        <code>NativeRegistry</code> inside the React layout. React owns its position and
        size; JUCE owns its painting. Perfect for waveform displays, meters fed from the
        audio thread, or any legacy component you are not ready to rewrite.
      </p>
      <Code title="C++ + TSX">{`// C++ — register a factory
vsreact::NativeRegistry registry;
registry.registerFactory ("waveform", [this] {
    return std::make_unique<WaveformDisplay> (processor);
});

// TSX — position it with flexbox
<NativeView nativeId="waveform" className="flex-1 rounded-lg overflow-hidden" />`}</Code>

      <h2 id="canvas">&lt;Canvas&gt; (since 0.0.27)</h2>
      <p>
        The raster escape hatch: <code>draw(pixels, width, height)</code> writes RGBA into
        an <code>ArrayBuffer</code> that <strong>aliases the node&apos;s C++-owned pixel
        store</strong> — a genuine binary channel, so per-pixel drawing never crosses the
        JSON bridge. The node is sized by <code>className</code>/<code>style</code> like
        any View; <code>width</code>/<code>height</code> are the pixel-buffer dimensions
        (set them to CSS size × device-pixel-ratio for a crisp result). <code>draw</code>{' '}
        re-runs when <code>deps</code> (or the buffer size) change.
      </p>
      <Code title="TSX">{`<Canvas
  className="w-24 h-24"
  width={96} height={96}
  deps={[value]}
  draw={(pixels, w, h) => {
    for (let i = 0; i < w * h; i++) {
      pixels[i * 4] = 255;           // R
      pixels[i * 4 + 3] = 255;       // A
    }
  }}
/>`}</Code>
      <p>
        <strong>Know the ceiling:</strong> QuickJS is too slow for per-frame procedural
        shading — one full 180×180 Blinn-Phong knob measured <strong>~217 ms per
        frame</strong>. <code>&lt;Canvas&gt;</code> suits modest procedural drawing that
        redraws occasionally; anything shader-like should be baked at build time and
        shipped as an image — which is exactly what the film-strip tooling below does.
      </p>

      <h2 id="film-strip">Film-strip knobs (since 0.0.27)</h2>
      <p>
        The commercial-plugin answer to the canvas perf ceiling:{' '}
        <code>bakeKnobStrip</code> (a build-time tool in the SDK&apos;s{' '}
        <code>src/tools/</code>) renders a pure knob shader to N rotation frames stacked
        vertically in one <strong>lossless-WebP sprite sheet</strong> plus a JSON
        manifest. At runtime, <code>FilmStripKnob</code> (exported from{' '}
        <code>@vsreact/core</code>) shows one frame via <code>Image</code> +{' '}
        <code>overflow: hidden</code> + <code>translateY</code> — no runtime shading, and
        the big strip URI crosses the bridge once, not per frame.
      </p>
      <Code title="bake at build time, show a frame at runtime">{`# build time — writes knob-strip.webp + knob-strip.json
bun run vsreact/js/src/tools/bakeKnobStrip.ts <outDir> [size] [frames]

// runtime — rotation in degrees within ±sweepDegrees/2
<FilmStripKnob rotation={-135 + 270 * value} strip={knobStrip} displaySize={72} />`}</Code>

      <Pager current="components" />
    </article>
  )
}
