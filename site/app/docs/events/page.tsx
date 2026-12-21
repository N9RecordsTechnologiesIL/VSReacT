import type { Metadata } from 'next'
import styles from '../docs.module.css'
import { Code, Crumbs, Pager } from '../ui'

export const metadata: Metadata = {
  title: 'Events & gestures',
  description:
    'Pointer events with DOM-style bubbling, drag gestures with pixel deltas, wheel-scroll containers, and per-node cursors.',
}

export default function Page() {
  return (
    <article className={styles.article}>
      <Crumbs slug="events" />
      <h1>Events &amp; gestures</h1>
      <p className={styles.lead}>
        The RootView hit-tests every mouse event into the shadow tree with DOM-style
        bubbling, maintains hover chains, and applies <code>hover:</code>/
        <code>active:</code> style layers natively — no JS round-trip for a hover repaint.
      </p>

      <h2 id="pointer">Pointer events</h2>
      <table className={styles.table}>
        <thead>
          <tr>
            <th>PROP</th>
            <th>PAYLOAD</th>
            <th>NOTES</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <code>onClick</code>
            </td>
            <td>—</td>
            <td>Fires on release over the pressed node.</td>
          </tr>
          <tr>
            <td>
              <code>onDoubleClick</code>
            </td>
            <td>—</td>
            <td>The DAW reset gesture — built-in controls use it for reset-to-default.</td>
          </tr>
          <tr>
            <td>
              <code>onWheel</code>
            </td>
            <td>
              <code>{'{dy, dx}'}</code>
            </td>
            <td>
              Controls get first refusal on the wheel; scroll containers keep it otherwise.{' '}
              <code>dy</code> is the notch fraction (~0.1/notch); <code>dx</code> is nonzero
              on trackpads and tilt wheels.
            </td>
          </tr>
          <tr>
            <td>
              <code>onMouseEnter</code> / <code>onMouseLeave</code>
            </td>
            <td>—</td>
            <td>Hover chain, parent-to-child, like the DOM.</td>
          </tr>
          <tr>
            <td>
              <code>onMouseDown</code> / <code>onMouseUp</code>
            </td>
            <td>—</td>
            <td>
              Drive <code>active:</code> styles.
            </td>
          </tr>
          <tr>
            <td>
              <code>onDragStart</code> / <code>onDrag</code> / <code>onDragEnd</code>
            </td>
            <td>
              <code>{'{dx, dy, x, y}'}</code>
            </td>
            <td>
              Deltas from the drag origin plus the live pointer position, in root
              coordinates — everything a knob or an XY pad needs.
            </td>
          </tr>
        </tbody>
      </table>

      <h2 id="drag">Drag gestures</h2>
      <p>
        The built-in knob maps vertical drag to value with{' '}
        <code>dragToValue(startValue, dy)</code>. Rolling your own control is a few lines:
      </p>
      <Code title="a custom vertical fader">{`function Fader({ value, onChange }) {
  const start = useRef(0);

  return (
    <View
      className="w-10 h-40 bg-zinc-900 rounded-lg cursor-pointer"
      onDragStart={() => { start.current = value; }}
      onDrag={(e) => onChange(clamp01(start.current - e.dy / 160))}
    >
      <View
        className="absolute left-0 right-0 bottom-0 bg-lime-400 rounded-lg"
        style={{ height: \`\${value * 100}%\` }}
      />
    </View>
  );
}`}</Code>

      <h2 id="keyboard">Keyboard &amp; focus (since 0.0.20)</h2>
      <p>
        A <code>View</code> with <code>onKeyDown</code>, <code>onKeyUp</code>,{' '}
        <code>onFocus</code>, <code>onBlur</code> or a <code>focus:</code> style joins the Tab
        order. Press <kbd>Tab</kbd> or <kbd>Shift+Tab</kbd> to move between controls.
        Keyboard focus shows a ring and scrolls the control into view. Text inputs join
        the same cycle. A menu or dialog keeps focus inside until you dismiss it.
      </p>
      <ul>
        <li>Adjust a knob or slider with the arrow keys. Hold <kbd>Shift</kbd> for fine steps.
          <kbd>PageUp</kbd> and <kbd>PageDown</kbd> move by 10%. <kbd>Home</kbd> and
          <kbd>End</kbd> jump to the limits. Press <kbd>0</kbd> to reset a knob with a default value.</li>
        <li>Activate a button or toggle with <kbd>Enter</kbd> or <kbd>Space</kbd>.
          Arrow keys move through grouped choices. In a menu, confirm with <kbd>Enter</kbd>
          or cancel with <kbd>Escape</kbd>.</li>
        <li>Move between sequencer cells with the arrows and press <kbd>Space</kbd> to toggle a step.
          On the piano, hold <kbd>Space</kbd> to play the selected note.</li>
      </ul>
      <p>
        Custom controls receive web key names in <code>event.key</code> and modifier flags
        in <code>shift</code>, <code>ctrl</code>, <code>alt</code> and <code>meta</code>.
        Use <code>keyFilter</code> to list the keys a control handles. Other keys and shortcuts
        with Ctrl, Alt or Command pass through to the host. The <code>sliderKeyTarget</code>
        helper calculates normalized values for range controls.
      </p>
      <Code title="Adjust a value without capturing host shortcuts">{`<View
  className="cursor-pointer rounded-lg focus:border-lime-400"
  keyFilter="ArrowUp|ArrowDown|Home|End"
  onKeyDown={(event) => {
    const next = sliderKeyTarget(value, event);
    if (next !== null) onChange(next);
  }}
/>`}</Code>
      <p>
        Holding a key can repeat <code>onKeyDown</code>. Use <code>onKeyUp</code> to handle
        release and <code>onBlur</code> to stop any held notes when focus leaves.
        For decorative elements, <code>pointer-events-none</code> passes pointer events
        through the entire subtree.
      </p>

      <h2 id="scroll">Scroll containers</h2>
      <p>
        Give a View <code>overflow-auto</code> (or <code>overflow-y-scroll</code> /{' '}
        <code>overflow-x-scroll</code>) and a bounded size: children lay out at full size,
        the mouse wheel scrolls, the painter clips and draws thumbs. Both axes work — an
        axis engages when its content actually overflows. Trackpads scroll horizontally
        with their real <code>deltaX</code>; mice map <kbd>Shift</kbd>+wheel to horizontal,
        like the web. Set <code>scrollTop</code> / <code>scrollLeft</code> to reset the
        offsets programmatically (say, when switching tabs).
      </p>
      <Code title="TSX">{`<View className="flex-1 overflow-y-scroll gap-2 p-3" scrollTop={0}>
  {items.map((item) => <Row key={item.id} item={item} />)}
</View>

<View className="h-24 overflow-x-scroll flex-row gap-2" scrollLeft={0}>
  {steps.map((step) => <StepCell key={step.id} step={step} />)}
</View>`}</Code>

      <h2 id="layout">Layout feedback — onLayout</h2>
      <p>
        Layout happens in C++ (Yoga), so JS normally never knows where anything landed.{' '}
        <code>onLayout</code> closes the loop: it fires with the node’s root-space rect
        (scroll-adjusted) whenever layout moves or resizes it — and only when the rect
        actually changes. This is the foundation for menus, tooltips, and popovers.
      </p>
      <Code title="TSX">{`import { useLayoutRect, useOverlay } from "@vsreact/core";

function InfoTip({ children }) {
  const [rect, onLayout] = useLayoutRect();
  const overlay = useOverlay();

  return (
    <View
      onLayout={onLayout}
      onMouseEnter={() => rect && overlay.show(
        <View className="absolute rounded-lg bg-zinc-800 px-3 py-2"
              style={{ left: rect.x, top: rect.y + rect.height + 4 }}>
          <Text className="text-[11]">{children}</Text>
        </View>
      )}
      onMouseLeave={() => overlay.hide()}
    >
      <Text className="text-faint">?</Text>
    </View>
  );
}`}</Code>
      <ul>
        <li>
          <code>useLayoutRect()</code> — <code>[rect, onLayout]</code> sugar for capturing
          the rect in state.
        </li>
        <li>
          <code>useOverlay()</code> — a slot in the overlay layer, which <code>render()</code>{' '}
          mounts after your app automatically so overlay content paints on top and receives
          input first. <code>show(node)</code> / <code>hide()</code>; unmount cleans up.
        </li>
        <li>
          The built-in <code>&lt;Select&gt;</code> is built entirely from these parts.
        </li>
      </ul>

      <h2 id="cursor">Cursors</h2>
      <p>
        Cursors come from classes — <code>cursor-pointer</code>, <code>cursor-text</code>,{' '}
        <code>cursor-default</code> — applied per-node by the hit-tester as the mouse moves.
      </p>

      <Pager current="events" />
    </article>
  )
}
