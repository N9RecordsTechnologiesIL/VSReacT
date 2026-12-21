import { stealth } from "@vsreact/core/themes";
// DrumDeck. Read the saved grid from the processor and send one cell
// per toggle. The step clock carries playhead and output level updates.

import { useEffect, useState } from "react";
import {
  render,
  configureTheme,
  native,
  Button,
  Knob,
  Meter,
  useNativeValue,
  NumberBox,
  StepSequencer,
  Text,
  View,
  registerFont,
  useNativeEvent,
  useParameter,
  normalizedToNatural,
  naturalToNormalized,
} from "@vsreact/core";
import { assets } from "./_assets";
import { ROW_LABELS, STEPS, makeDefaultPattern } from "./sequencer";

const ORANGE = "#FF7A3D";
const TEAL = "#35E0DC";
const FONT = "DrumDeck Narrow";

registerFont({ family: FONT, src: assets["narrow.otf"] });

configureTheme({ preset: stealth,
  colors: {
    background: "#111312",
    panel: "#1A1C1B",
    well: "#0B0D0D",
    line: "#2E312F",
    accent: TEAL,
    text: "#EDEBE6",
    muted: "#B8B9B2",
    faint: "#A8AEA5",
  },
});

const CELL = 38;
const GAP = 6;

/** The step numbers over the grid, teal on the playing column. */
function StepNumbers({ playhead }: { playhead: number }) {
  return (
    <View className="flex-row" style={{ columnGap: GAP, marginLeft: 51 }}>
      {Array.from({ length: STEPS }, (_, i) => (
        <Text
          key={i}
          className="text-center text-[14] font-bold"
          style={{ width: CELL, color: i === playhead ? TEAL : "#B8B9B2", fontFamily: FONT }}
        >
          {i + 1}
        </Text>
      ))}
    </View>
  );
}

function Transport() {
  const run = useParameter("run");
  const running = run.value >= 0.5;
  const set = (on: boolean) => {
    run.begin();
    run.set(on ? 1 : 0);
    run.end();
  };

  return (
    <View className="flex-row gap-2">
      <Button
        label="▶ RUN"
        size="md"
        variant={running ? "solid" : "outline"}
        accentColor={TEAL}
        onClick={() => set(true)}
      />
      <Button label="■ STOP" size="md" variant={running ? "outline" : "solid"} accentColor="#8E8C84" onClick={() => set(false)} />
    </View>
  );
}

function Tempo() {
  const tempo = useParameter("tempo");
  const bpm = Math.round(normalizedToNatural(tempo.value, tempo));


  return (
    <View className="items-center gap-1">
      <Text className="text-faint text-[11] font-bold tracking-widest">TEMPO</Text>
      <View className="flex-row items-center gap-1">
        <NumberBox steppers
          value={bpm}
          min={tempo.min}
          max={tempo.max}
          step={1}
          width={72}
          format={(v) => String(Math.round(v))}
          defaultValue={Math.round(normalizedToNatural(tempo.defaultValue, tempo))}
          onBegin={tempo.begin}
          onChange={(v) => tempo.set(naturalToNormalized(v, tempo))}
          onEnd={tempo.end}
        />
        <Text className="text-faint text-[10] font-bold">BPM</Text>
      </View>
    </View>
  );
}

function OutputMeter() {
  const { level } = useNativeValue("step", { level: 0 });
  const db = 20 * Math.log10(Math.max(0.001, level));
  return (
    <View className="flex-row items-center gap-3">
      <Text className="text-muted text-[11] font-bold tracking-widest">OUT</Text>
      <Meter horizontal length={128} thickness={9} value={(db + 60) / 60} color={TEAL} hotFrom={0.95} hotColor={ORANGE} />
      <Text className="text-text w-[62] text-right text-[14]" style={{ fontFamily: FONT }}>
        {db <= -60 ? "−∞ dB" : db.toFixed(1) + " dB"}
      </Text>
    </View>
  );
}

function Level() {
  const level = useParameter("level");
  return (
    <View className="flex-row items-center gap-3">
      <View className="items-center gap-1 w-[68]">
        <Text className="text-muted text-[11] font-bold tracking-widest">LEVEL</Text>
        <Text className="text-text text-[19]" style={{ fontFamily: FONT }}>
          {Math.round(level.value * 100)}%
        </Text>
      </View>
      <Knob value={level.value} size={60} defaultValue={level.defaultValue}
        valueColor={TEAL} onChange={level.set} onBegin={level.begin} onEnd={level.end}
      />
    </View>
  );
}

function sendPattern(rows: boolean[][], initial = false) {
  native.call("drums:pattern", { initial, rows: rows.map((row) => row.map(Number)) });
}

function App() {
  const [stored] = useState<boolean[][] | null>(() => native.call("drums:getPattern", {}) ?? null);
  const [pattern, setPattern] = useState(() => stored ?? makeDefaultPattern());
  const [undo, setUndo] = useState<boolean[][] | null>(null);
  const [playhead, setPlayhead] = useState(0);
  const running = useParameter("run").value >= 0.5;
  const replace = (next: boolean[][]) => {
    if (next.every((row, r) => row.every((pad, s) => pad === pattern[r][s]))) return;
    setUndo(pattern);
    setPattern(next);
    sendPattern(next);
  };

  useNativeEvent("step", (clock: { n: number }) => setPlayhead(clock.n));

  useNativeEvent("drums:restored", (rows: boolean[][]) => {
    setPattern(rows);
    setUndo(null);
  });

  // Initialize only on first open. The processor owns subsequent edits,
  // including an intentionally empty grid.
  useEffect(() => {
    if (stored === null) sendPattern(makeDefaultPattern(), true);
  }, [stored]);

  const toggle = (row: number, step: number, on: boolean) => {
    setUndo(pattern);
    setPattern((rows) => rows.map((cells, r) => (r === row ? cells.map((c, s) => (s === step ? on : c)) : cells)));
    native.call("drums:cell", { row, step, on });
  };

  return (
    <View className="w-full h-full bg-background items-center justify-center gap-3 px-5">
      <View className="w-full flex-row items-center justify-between pb-2">
        <Text className="text-text text-[27] font-bold" style={{ letterSpacing: 3 }}>DRUMDECK</Text>
        <Text className="text-muted text-[12] font-bold tracking-widest">16 STEPS  /  3 TRACKS</Text>
        <OutputMeter />
      </View>
      <View className="w-full flex-row items-center justify-between rounded-xl border border-line bg-panel px-6 py-3">
        <Tempo />
        <Transport />
        <Level />
      </View>
      <View className="w-full rounded-xl border border-line bg-panel px-3 py-4 gap-3 items-center">
        <StepNumbers playhead={running ? playhead : -1} />
        <StepSequencer
          pattern={pattern}
          playhead={running ? playhead : undefined}
          rowLabels={[...ROW_LABELS]}
          cellSize={CELL}
          gap={GAP}
          groupEvery={4}
          cellColor="#242624"
          downbeatColor="#3C403C"
          activeColor={ORANGE}
          playheadColor={TEAL}
          labelColor="#C6CCC1"
          onToggle={toggle}
        />
      </View>
      <View className="w-full flex-row items-center gap-2">
        <Text className="text-muted text-[13] flex-1">Arrows move between pads. Space toggles a step.</Text>
        <Button label="Undo" variant="outline" disabled={!undo} onClick={() => {
          if (undo) { setPattern(undo); sendPattern(undo); setUndo(null); }
        }} />
        <Button label="Clear" variant="ghost" onClick={() => replace(pattern.map((row) => row.map(() => false)))} />
        <Button label="Default pattern" variant="outline" onClick={() => replace(makeDefaultPattern())} />
      </View>
    </View>
  );
}

render(<App />);
