// The step sequencer grid — rows of cells you click on and off, with a
// playhead column the host drives. Patterns live in the app's state;
// the component is fully controlled.

import { memo, useCallback, useRef, useState } from "react";
import { choiceKeys, activateKeys } from "./interaction";
import { View, Text } from "./primitives";
import { accentColor as themeAccent, skin, type ControlSkin } from "./theme";

export interface StepSequencerProps {
  /** rows × steps. `pattern[row][step]` true = lit. */
  pattern: boolean[][];
  /** The column currently playing — painted with a bright ring. */
  playhead?: number;
  /** Printed left of each row ("KICK", "SNARE"…). */
  rowLabels?: string[];
  /** Cell edge length. Default 20. */
  cellSize?: number;
  /** Space between cells. Default 5. */
  gap?: number;
  /** Downbeat tint every N steps. Default 4; 0 disables. */
  groupEvery?: number;
  disabled?: boolean;
  cellColor?: string;
  /** Downbeat cells (step 0, 4, 8…) when unlit. */
  downbeatColor?: string;
  activeColor?: string;
  playheadColor?: string;
  labelColor?: string;
  onToggle: (row: number, step: number, next: boolean) => void;
}

export function StepSequencer({
  pattern,
  playhead,
  rowLabels,
  cellSize = 20,
  gap = 5,
  groupEvery = 4,
  disabled,
  cellColor = skin().name === "classic" ? "#242922" : skin().well,
  downbeatColor = skin().name === "classic" ? "#2E342B" : skin().track,
  activeColor = themeAccent(),
  playheadColor = skin().text,
  labelColor = skin().muted,
  onToggle,
}: StepSequencerProps) {
  // One Tab stop for the entire grid, including non-rectangular patterns.
  const [cursor, setCursor] = useState([0, 0]);
  const [focused, setFocused] = useState(false);
  const toggleRef = useRef(onToggle);
  toggleRef.current = onToggle;
  const select = useCallback((r: number, s: number, next: boolean) => {
    setCursor([r, s]);
    toggleRef.current(r, s, next);
  }, []);
  const t = skin();
  const rows = pattern.map((_, i) => i).filter((i) => pattern[i].length);
  const row = rows.includes(cursor[0]) ? cursor[0] : rows[0];
  const last = (pattern[row]?.length ?? 0) - 1;
  const col = Math.min(cursor[1], last);
  const labelWidth =
    rowLabels !== undefined && rowLabels.length > 0
      ? Math.max(...rowLabels.map((label) => label.length)) * 7 + 10
      : 0;

  return (
    <View
      className={disabled ? "opacity-40" : ""}
      style={{ rowGap: gap }}
      keyFilter={choiceKeys + "|" + activateKeys}
      onFocus={disabled || !rows.length ? undefined : () => setFocused(true)}
      onBlur={disabled || !rows.length ? undefined : () => setFocused(false)}
      onKeyDown={disabled || !rows.length ? undefined : ({ key }) => {
        switch (key) {
          case "Home": setCursor([row, 0]); break;
          case "End": setCursor([row, last]); break;
          case "ArrowLeft": setCursor([row, Math.max(0, col - 1)]); break;
          case "ArrowRight": setCursor([row, Math.min(last, col + 1)]); break;
          case "ArrowUp": setCursor([rows[rows.indexOf(row) - 1] ?? row, col]); break;
          case "ArrowDown": setCursor([rows[rows.indexOf(row) + 1] ?? row, col]); break;
          case "Enter":
          case " ": onToggle(row, col, !pattern[row][col]); break;
        }
      }}
    >
      {pattern.map((cells, r) => (
        <View key={r} className="flex-row items-center" style={{ columnGap: gap }}>
          {labelWidth > 0 ? (
            <Text
              className="text-[10] font-bold tracking-widest"
              style={{ width: labelWidth, color: labelColor }}
            >
              {rowLabels?.[r] ?? ""}
            </Text>
          ) : null}
          {cells.map((lit, s) => (
            <Pad
              key={s} row={r} step={s} size={cellSize} theme={t}
              lit={lit} selected={!disabled && focused && r === row && s === col}
              playing={s === playhead} playheadColor={playheadColor}
              color={lit ? activeColor : groupEvery > 0 && s % groupEvery === 0 ? downbeatColor : cellColor}
              select={disabled ? undefined : select}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

// An advancing playhead need only update the departing and arriving
// columns. Keep primitive props stable across pattern and transport updates.
const Pad = memo(function Pad({ row, step, size, theme: t, lit, color, selected, playing, playheadColor, select }: {
  row: number; step: number; size: number; theme: ControlSkin; lit: boolean;
  color: string; selected: boolean; playing: boolean; playheadColor: string;
  select?: StepSequencerProps["onToggle"];
}) {
  const tactile = t.physical || t.name === "classic";
  const ring = selected ? t.text : playing ? playheadColor : tactile ? "#00000055" : t.line;
  return (
    <View
      className={select ? "cursor-pointer hover:opacity-80 active:opacity-60" : ""}
      style={{
        width: size, height: size,
        borderRadius: Math.min(size / 4, t.radius, 5),
        backgroundColor: color,
        borderColor: ring, borderWidth: selected ? 3 : playing ? 2 : 1,
        ...(tactile ? {
          backgroundLayers: [{ gradientType: "linear", gradientStops: [
            { offset: 0, color: lit ? "#FFFFFF88" : "#FFFFFF35" },
            { offset: 0.1, color: "#FFFFFF00" }, { offset: 0.83, color: "#00000000" },
            { offset: 1, color: "#00000055" },
          ] }],
        } : {}),
      }}
      onClick={select ? () => select(row, step, !lit) : undefined}
    />
  );
});
