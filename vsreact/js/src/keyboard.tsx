// The playable piano keyboard — preview a patch without touching the
// host. Views only (white row + absolutely-positioned blacks); press
// for note-on, release for note-off, drag across keys for glissando.

import { activateKeys, choiceKeys } from "./interaction";
import { useEffect, useMemo, useRef, useState } from "react";
import { View, Text, type DragEventPayload, type LayoutRect } from "./primitives";
import { accentColor as themeAccent, skin } from "./theme";
import { midiNoteName } from "./format";

const BLACK_SEMIS = new Set([1, 3, 6, 8, 10]);
const isBlack = (note: number) => BLACK_SEMIS.has(((note % 12) + 12) % 12);

const ivory = [{
  gradientType: "linear",
  gradientStops: [
    { offset: 0, color: "#00000042" }, { offset: 0.12, color: "#FFFFFF00" },
    { offset: 0.91, color: "#FFFFFF18" }, { offset: 0.95, color: "#00000048" },
    { offset: 1, color: "#0000001A" },
  ],
}];
const ebony: import("./tw").Style[] = [{
  gradientType: "linear",
  gradientStops: [
    { offset: 0, color: "#00000066" }, { offset: 0.8, color: "#FFFFFF20" },
    { offset: 0.87, color: "#FFFFFF48" }, { offset: 0.9, color: "#00000044" },
    { offset: 1, color: "#00000011" },
  ],
}, {
  gradientType: "linear", gradientAngle: 90,
  gradientStops: [
    { offset: 0, color: "#00000044" }, { offset: 0.15, color: "#FFFFFF22" },
    { offset: 0.24, color: "#FFFFFF00" }, { offset: 0.91, color: "#00000033" },
    { offset: 1, color: "#FFFFFF28" },
  ],
}];
const shadowRaised = [{ color: "#00000055", radius: 3, offsetY: 3 }];
const shadowPressed = [{ color: "#00000055", radius: 3, offsetY: 1 }];

export interface PianoKeyboardProps {
  /** MIDI note of the leftmost key (snapped down to a white key).
      Default 48 (C3). */
  startNote?: number;
  /** Whole octaves; the keyboard ends on the top C. Default 2. */
  octaves?: number;
  /** Width of one white key. Default 24. */
  whiteKeyWidth?: number;
  /** White-key height; blacks are 60% of it. Default 96. */
  height?: number;
  /** Externally-held notes (host MIDI in) — painted active. */
  heldNotes?: number[];
  /** Prints "C3" on each C. Default true. */
  showOctaveLabels?: boolean;
  disabled?: boolean;
  whiteColor?: string;
  blackColor?: string;
  activeColor?: string;
  borderColor?: string;
  onNoteOn?: (note: number) => void;
  onNoteOff?: (note: number) => void;
}

export function PianoKeyboard({
  startNote = 48,
  octaves = 2,
  whiteKeyWidth = 24,
  height = 96,
  heldNotes,
  showOctaveLabels = true,
  disabled,
  whiteColor,
  blackColor,
  activeColor = themeAccent(),
  borderColor,
  onNoteOn,
  onNoteOff,
}: PianoKeyboardProps) {
  const [pressed, setPressed] = useState<number | null>(null);
  const active = useRef<number | null>(null);

  const t = skin();
  const sculpted = t.physical || t.name === "classic";
  whiteColor ??= t.name === "ether" ? "#F1E9FF" : t.name === "ember" ? "#F7E4C4" : sculpted ? "#F6F5EF" : t.well;
  blackColor ??= t.name === "blueprint" ? "#D6EEFF"
    : t.name === "ether" ? "#28213F" : t.name === "standard" ? "#21314B"
    : sculpted ? "#17191C" : t.screen;
  borderColor ??= sculpted ? "#00000066" : t.line;
  const bounds = useRef<LayoutRect | null>(null);
  const blackWidth = whiteKeyWidth * 0.62;
  const blackHeight = height * 0.6;
  const { whites, blacks } = useMemo(() => {
    const whites: number[] = [];
    const blacks: Array<{ note: number; left: number }> = [];
    const count = Math.max(1, Math.round(octaves) || 1) * 7 + 1;
    let base = Math.max(0, Math.min(127, Math.round(startNote) || 0));
    if (isBlack(base)) --base;
    for (let note = base; note <= 127 && whites.length < count; ++note) {
      if (isBlack(note)) blacks.push({ note, left: whites.length * whiteKeyWidth - blackWidth / 2 });
      else whites.push(note);
    }
    return { whites, blacks };
  }, [startNote, octaves, whiteKeyWidth]);
  const base = whites[0];
  const whiteCount = whites.length;
  const [cursor, setCursor] = useState(base);
  const [focused, setFocused] = useState(false);
  const top = whites[whites.length - 1];
  const selected = Math.max(base, Math.min(top, cursor));
  const off = useRef(onNoteOff);
  off.current = onNoteOff;
  useEffect(() => () => {
    if (active.current !== null) off.current?.(active.current);
    active.current = null;
  }, []);
  useEffect(() => {
    if (disabled || (active.current !== null && (active.current < base || active.current > top))) {
      release();
      setFocused(false);
    }
  }, [disabled, base, top]);

  const press = (note: number) => {
    if (active.current === note) return;
    if (active.current !== null) onNoteOff?.(active.current);
    active.current = note;
    setCursor(note);
    setPressed(note);
    onNoteOn?.(note);
  };

  const release = () => {
    if (active.current === null) return;
    onNoteOff?.(active.current);
    active.current = null;
    setPressed(null);
  };

  /** The key under a keyboard-local pointer position (glissando). */
  const noteAt = (x: number, y: number): number => {
    if (y <= blackHeight) {
      for (const black of blacks) {
        if (x >= black.left && x <= black.left + blackWidth) return black.note;
      }
    }
    const index = Math.min(whiteCount - 1, Math.max(0, Math.floor(x / whiteKeyWidth)));
    return whites[index];
  };

  const isActive = (note: number) =>
    pressed === note || (heldNotes !== undefined && heldNotes.includes(note));

  const keyHandlers = (note: number, centerX: number, centerY: number) =>
    disabled
      ? {}
      : {
          onMouseDown: () => press(note),
          onMouseUp: release,
          onDrag: (e: DragEventPayload) => {
            const box = bounds.current;
            // Native drags carry root coordinates. Use the original key centre
            // only until layout is available or with an older delta-only host.
            press(box && Number.isFinite(e.x) && Number.isFinite(e.y)
              ? noteAt(e.x - box.x, e.y - box.y)
              : noteAt(centerX + e.dx, centerY + e.dy));
          },
          onDragEnd: release,
        };

  return (
    <View
      className={`flex-row relative ${disabled ? "opacity-40" : "cursor-pointer"}`}
      style={{ width: whiteCount * whiteKeyWidth, height }}
      onLayout={(rect) => { bounds.current = rect; }}
      keyFilter={choiceKeys + "|" + activateKeys}
      onFocus={disabled ? undefined : () => setFocused(true)}
      onBlur={disabled ? undefined : () => { setFocused(false); release(); }}
      onKeyUp={disabled ? undefined : ({ key }) => { if (key === "Enter" || key === " ") release(); }}
      onKeyDown={disabled ? undefined : ({ key }) => {
        if (key === "Enter" || key === " ") return press(selected);
        const move = key === "ArrowRight" ? 1 : key === "ArrowLeft" ? -1
          : key === "ArrowUp" ? 12 : key === "ArrowDown" ? -12 : 0;
        const next = key === "Home" ? base : key === "End" ? top : Math.max(base, Math.min(top, selected + move));
        if (active.current !== null) press(next);
        else setCursor(next);
      }}
    >
      {whites.map((note, i) => (
        <View
          key={note}
          className="border rounded-b-[3] justify-end items-center pb-1"
          style={{
            width: whiteKeyWidth,
            height,
            ...(sculpted ? { backgroundLayers: ivory } : { borderRadius: Math.min(4, t.radius) }),
            backgroundColor: isActive(note) ? activeColor : whiteColor,
            borderColor: focused && selected === note ? activeColor : borderColor,
            borderWidth: focused && selected === note ? 3 : 1,
          }}
          {...keyHandlers(note, (i + 0.5) * whiteKeyWidth, height * 0.8)}
        >
          {showOctaveLabels && ((note % 12) + 12) % 12 === 0 ? (
            <Text className="text-[8] font-bold" style={{ color: isActive(note) ? t.onAccent : sculpted || t.name === "ether" ? "#514F4B" : t.text }}>
              {midiNoteName(note)}
            </Text>
          ) : null}
        </View>
      ))}
      {blacks.map((black) => (
        <View
          key={black.note}
          className="absolute border rounded-b-[3]"
          style={{
            left: black.left,
            top: 0,
            width: blackWidth,
            height: blackHeight,
            ...(sculpted
              ? { backgroundLayers: ebony, boxShadow: isActive(black.note) ? shadowPressed : shadowRaised }
              : { borderRadius: Math.min(t.radius, 3) }),
            backgroundColor: isActive(black.note) ? activeColor : blackColor,
            borderColor: focused && selected === black.note ? activeColor : t.name === "neon" ? t.readout : borderColor,
            borderWidth: focused && selected === black.note ? 3 : 1,
          }}
          {...keyHandlers(black.note, black.left + blackWidth / 2, blackHeight / 2)}
        />
      ))}
    </View>
  );
}
