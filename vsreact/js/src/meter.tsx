// Meter — the level meter every plugin needs: painted bar with a hot zone
// and a peak-hold line that holds, then falls. Feed it any 0..1 value
// (typically pushed from C++ via useNativeEvent).

import { memo, useEffect, useRef, useState } from "react";
import { Svg, SvgPath, View, Text } from "./primitives";
import { accentColor as themeAccent, skin } from "./theme";

const clamp01 = (v: number) => Math.min(1, Math.max(0, v || 0));

export interface PeakHoldOptions {
  /** How long a peak is held before it starts falling. Default 600ms. */
  holdMs?: number;
  /** Fall rate once the hold expires, in value/second. Default 1.5. */
  decayPerSecond?: number;
}

export interface PeakHoldState {
  peak: number;
  heldForMs: number;
}

/** One peak-hold step (pure, testable): new peaks latch instantly and
    reset the hold timer; after holdMs the peak decays toward the value. */
export function peakHoldStep(
  state: PeakHoldState,
  value: number,
  dtMs: number,
  { holdMs = 600, decayPerSecond = 1.5 }: PeakHoldOptions = {},
): PeakHoldState {
  if (value >= state.peak) return { peak: value, heldForMs: 0 };

  const heldForMs = state.heldForMs + dtMs;
  if (heldForMs < holdMs) return { peak: state.peak, heldForMs };

  return { peak: Math.max(value, state.peak - decayPerSecond * (dtMs / 1000)), heldForMs };
}

const FRAME_MS = 33; // meters read fine at ~30fps

/** The held peak for a live value — drives the Meter's peak line. */
export function usePeakHold(value: number, options: PeakHoldOptions = {}): number {
  return useMeterPeak(value, options, true);
}

function useMeterPeak(value: number, options: PeakHoldOptions, enabled: boolean): number {
  // Latch every incoming value, including transients shorter than a timer
  // tick. No periodic work while the meter is still or rising.
  const state = useRef({ peak: value, value, last: 0, timer: undefined as ReturnType<typeof setTimeout> | undefined });
  const [, redraw] = useState(0);
  const { holdMs = 600, decayPerSecond = 1.5 } = options;
  useEffect(() => {
    const s = state.current;
    return () => {
      if (s.timer !== undefined) clearTimeout(s.timer);
      s.timer = undefined;
    };
  }, [holdMs, decayPerSecond, enabled]);

  useEffect(() => {
    const s = state.current;
    s.value = value;
    if (!enabled || value >= s.peak) {
      if (s.timer !== undefined) clearTimeout(s.timer);
      s.timer = undefined;
      s.peak = value;
      return;
    }
    if (s.timer !== undefined || !(decayPerSecond > 0)) return;

    const fall = () => {
      const now = Date.now();
      s.peak = Math.max(s.value, s.peak - decayPerSecond * Math.max(0, now - s.last) / 1000);
      s.last = now;
      s.timer = s.peak > s.value ? setTimeout(fall, FRAME_MS) : undefined;
      redraw((n) => n + 1);
    };
    s.last = Date.now() + Math.max(0, holdMs);
    s.timer = setTimeout(fall, Math.max(0, holdMs) + FRAME_MS);
  }, [value, enabled, holdMs, decayPerSecond]);

  return enabled ? Math.max(state.current.peak, value) : value;
}

export interface MeterProps {
  /** Level 0..1. */
  value: number;
  /** Named themes default to a full panel unless strip geometry is supplied. */
  display?: "panel" | "bar";
  /** Long-axis length. Default 120 for strips, 220 for panels. */
  length?: number;
  /** Short-axis thickness. Default 10. */
  thickness?: number;
  /** Horizontal bar instead of the vertical default. */
  horizontal?: boolean;
  /** Fill from the top (vertical) / right (horizontal) — gain-reduction
      meters. Default false. */
  reverse?: boolean;
  /** Show the peak-hold line. Default true. */
  peak?: boolean;
  holdMs?: number;
  decayPerSecond?: number;
  /** Where the fill turns hot. Default 0.85 on bars; 0 dB on a +3 dB panel. */
  hotFrom?: number;
  trackColor?: string;
  color?: string;
  hotColor?: string;
  label?: string;
}

/** A natively painted level meter with hot zone + peak hold. */
export function Meter({
  value,
  display,
  length: requestedLength,
  thickness: requestedThickness,
  horizontal,
  reverse = false,
  peak = true,
  holdMs,
  decayPerSecond,
  hotFrom,
  trackColor,
  color,
  hotColor,
  label,
}: MeterProps) {
  const level = clamp01(value);
  const held = useMeterPeak(level, { holdMs, decayPerSecond }, peak);
  const t = skin();
  const panel = display === "panel" || (display === undefined && t.name !== "classic" &&
    requestedLength === undefined && requestedThickness === undefined && horizontal === undefined && !reverse);
  const length = requestedLength ?? (panel ? 220 : 120);
  const thickness = requestedThickness ?? 10;
  const hot = clamp01(hotFrom ?? (panel ? dbPosition(0) : 0.85));
  if (panel) {
    const analog = t.name === "instrument" || t.name === "steel" || t.name === "ember";
    const props = { level, held, hot, label, length, peak, trackColor, color, hotColor };
    return analog ? <NeedleMeter {...props} /> : <LedMeter {...props} />;
  }
  trackColor ??= t.name === "classic" ? "#141714" : t.track;
  color ??= themeAccent();
  hotColor ??= t.name === "classic" ? "#FF4545" : t.danger;

  const fill = Math.min(level, hot) * length;
  const hotFill = level > hot ? (level - hot) * length : 0;
  const peakAt = clamp01(held) * length;

  const segments = t.name === "classic" ? null : (
    <StripMask length={length} thickness={thickness} horizontal={horizontal} track={trackColor} />
  );
  const bar = horizontal ? (
    <View
      className="relative rounded overflow-hidden"
      style={{ width: length, height: thickness, borderRadius: Math.min(t.radius, thickness / 3), backgroundColor: trackColor }}
    >
      <View
        className="absolute top-0 bottom-0"
        style={reverse ? { right: 0, width: fill, backgroundColor: color } : { left: 0, width: fill, backgroundColor: color }}
      />
      {hotFill > 0 ? (
        <View
          className="absolute top-0 bottom-0"
          style={
            reverse
              ? { right: hot * length, width: hotFill, backgroundColor: hotColor }
              : { left: hot * length, width: hotFill, backgroundColor: hotColor }
          }
        />
      ) : null}
      {segments}
      {peak && peakAt > 2 ? (
        <View
          className="absolute top-0 bottom-0 w-[2]"
          style={
            reverse
              ? { right: peakAt - 2, backgroundColor: held >= hot ? hotColor : color }
              : { left: peakAt - 2, backgroundColor: held >= hot ? hotColor : color }
          }
        />
      ) : null}
    </View>
  ) : (
    <View
      className="relative rounded overflow-hidden"
      style={{ width: thickness, height: length, borderRadius: Math.min(t.radius, thickness / 3), backgroundColor: trackColor }}
    >
      <View
        className="absolute left-0 right-0"
        style={reverse ? { top: 0, height: fill, backgroundColor: color } : { bottom: 0, height: fill, backgroundColor: color }}
      />
      {hotFill > 0 ? (
        <View
          className="absolute left-0 right-0"
          style={
            reverse
              ? { top: hot * length, height: hotFill, backgroundColor: hotColor }
              : { bottom: hot * length, height: hotFill, backgroundColor: hotColor }
          }
        />
      ) : null}
      {segments}
      {peak && peakAt > 2 ? (
        <View
          className="absolute left-0 right-0 h-[2]"
          style={
            reverse
              ? { top: peakAt - 2, backgroundColor: held >= hot ? hotColor : color }
              : { bottom: peakAt - 2, backgroundColor: held >= hot ? hotColor : color }
          }
        />
      ) : null}
    </View>
  );

  if (label === undefined) return bar;

  return (
    <View className="items-center gap-2">
      {bar}
      <Text className="text-faint text-[10] font-bold tracking-widest">{label}</Text>
    </View>
  );
}

export interface RingMeterProps {
  /** Level 0..1. */
  value: number;
  /** Diameter. Default 64. */
  size?: number;
  thickness?: number;
  /** Where the arc turns hot, 0..1. Default 0.85; 1 disables. */
  hotFrom?: number;
  trackColor?: string;
  color?: string;
  hotColor?: string;
  /** Center readout. Default: none. */
  format?: (value: number) => string;
  label?: string;
}

/** A circular level meter on the native arc keys — channel-strip level
    rings, macro amounts, gain-reduction dials. */
export function RingMeter({
  value,
  size = 64,
  thickness,
  hotFrom = 0.85,
  trackColor = skin().name === "classic" ? "#FFFFFF14" : skin().track,
  color = themeAccent(),
  hotColor = skin().name === "classic" ? "#FF4545" : skin().danger,
  format,
  label,
}: RingMeterProps) {
  const level = clamp01(value);
  const hot = clamp01(hotFrom);
  const arcThickness = thickness ?? Math.max(3, size * 0.09);
  const START = -135;
  const SWEEP = 270;

  const t = skin();
  const marked = t.physical || t.name === "blueprint" || t.name === "neon";
  const inset = marked && size >= 48 ? Math.round(size * 0.1) : 0;
  const ring = (
    <View className="relative items-center justify-center" style={{ width: size, height: size }}>
      <View
        className="absolute"
        style={{
          left: inset, top: inset, width: size - inset * 2, height: size - inset * 2,
          arcTrackColor: trackColor,
          arcColor: color,
          arcStart: START,
          arcEnd: START + SWEEP,
          arcValueStart: START,
          arcValueEnd: START + SWEEP * Math.min(level, hot),
          arcThickness,
        }}
      />
      {level > hot ? (
        <View
          className="absolute"
          style={{
            left: inset, top: inset, width: size - inset * 2, height: size - inset * 2,
            arcTrackColor: "#00000000",
            arcColor: hotColor,
            arcStart: START,
            arcEnd: START + SWEEP,
            arcValueStart: START + SWEEP * hot,
            arcValueEnd: START + SWEEP * level,
            arcThickness,
          }}
        />
      ) : null}
      {inset > 0 && (
        <Svg viewBox="0 0 100 100" className="absolute inset-0">
          <SvgPath d={ringTicks} fill="none" stroke={t.muted} strokeWidth={1.2} />
        </Svg>
      )}
      {format !== undefined ? (
        <Text className="text-[11] font-bold" style={{ color: level > hot ? hotColor : color }}>
          {format(level)}
        </Text>
      ) : null}
    </View>
  );

  if (label === undefined) return ring;

  return (
    <View className="items-center gap-2">
      {ring}
      <Text className="text-faint text-[10] font-bold tracking-widest">{label}</Text>
    </View>
  );
}
// A single static path cuts all the inter-segment gaps. Only the two
// fill lengths and peak marker change as samples arrive.
const StripMask = memo(function StripMask({ length, thickness, horizontal, track }: {
  length: number; thickness: number; horizontal?: boolean; track: string;
}) {
  const count = Math.min(96, Math.floor(length / 5));
  if (count < 2) return null;
  const gaps = [];
  for (let i = 1; i < count; i++) {
    const x = Math.round(i * length / count);
    gaps.push(horizontal ? `M ${x} 0 V ${thickness}` : `M 0 ${x} H ${thickness}`);
  }
  return (
    <Svg className="absolute inset-0" viewBox={horizontal ? `0 0 ${length} ${thickness}` : `0 0 ${thickness} ${length}`}>
      <SvgPath d={gaps.join(" ")} fill="none" stroke={track} strokeWidth={1} />
    </Svg>
  );
});

interface PanelProps extends Pick<MeterProps, "label" | "trackColor" | "color" | "hotColor"> {
  level: number;
  held: number;
  hot: number;
  peak: boolean;
  length: number;
}

const dbPosition = (n: number) => 10 ** ((n - 3) / 20);
const rnd = (v: number) => Math.round(v * 10) / 10;
function point(x: number, y: number, a: number, r: number) {
  return [rnd(x + r * Math.sin(a)), rnd(y - r * Math.cos(a))];
}
const ringTicks = Array.from({ length: 31 }, (_, i) => {
  const a = (i - 15) * Math.PI / 20;
  return `M ${point(50, 50, a, i % 5 ? 46 : 43)} L ${point(50, 50, a, 49)}`;
}).join(" ");

const dial = (v: number, r: number) => point(110, 136, (v - 0.5) * 1.68, r);
const line = (v: number, r1: number, r2: number) => `M ${dial(v, r1)} L ${dial(v, r2)}`;
const sweep = (from: number, to: number, r: number) =>
  `M ${dial(from, r)} A ${r} ${r} 0 0 1 ${dial(to, r)}`;
const vuMarks = Array.from({ length: 51 }, (_, i) => line(i / 50, 90, i % 5 === 0 ? 83 : 87)).join(" ");
const dbLabels = [-20, -10, -7, -5, -3, -2, -1, 0, 1, 2, 3];
const marks = dbLabels.map(n => line(dbPosition(n), 95, 104)).join(" ");

const DialScale = memo(function DialScale({ scale, hot, hotColor, label }: {
  scale: number; hot: number; hotColor: string; label: string;
}) {
  return (
    <>
      <Svg viewBox="0 0 220 112" className="absolute inset-0">
        <SvgPath d={sweep(0, 1, 91) + " " + vuMarks} fill="none" stroke="#363029" />
        <SvgPath d={sweep(0, 1, 96)} fill="none" stroke="#29241E" strokeWidth={2} />
        {hot < 1 && <SvgPath d={sweep(hot, 1, 97)} fill="none" stroke={hotColor} strokeWidth={6} />}
        <SvgPath d={marks} fill="none" stroke="#302722" strokeWidth={1.5} />
      </Svg>
      {dbLabels.map(n => {
        const v = dbPosition(n);
        const [x, y] = dial(v, 114);
        return (
          <Text key={n} className="absolute font-bold text-center" style={{
            left: (x - 13) * scale, top: (y - 6) * scale, width: 26 * scale, height: 12 * scale,
            rotate: (v - 0.5) * 96, fontSize: 10 * scale, color: v > hot ? hotColor : "#302722",
          }}>{n}</Text>
        );
      })}
      <Text className="absolute font-bold text-center truncate" style={{
        left: 55 * scale, top: 69 * scale, width: 110 * scale, fontSize: 14 * scale, color: "#211C18",
      }}>{label}</Text>
    </>
  );
});

function NeedleMeter({ level, held, hot, peak, length, trackColor, color, hotColor = "#BD331F", label }: PanelProps) {
  const t = skin();
  const scale = length / 220;
  const paper = trackColor ?? (t.name === "steel" ? "#F9F7EE" : t.name === "ember" ? "#FFD898" : "#FBE8BD");
  return (
    <View className="relative rounded-md overflow-hidden" style={{
      width: length, height: 112 * scale, backgroundColor: paper,
      backgroundLayers: [{ gradientType: "linear", gradientStops: [
        { offset: 0, color: "#00000045" }, { offset: 0.18, color: "#FFFFFF18" },
        { offset: 0.9, color: "#FFFFFF00" }, { offset: 1, color: "#00000020" },
      ] }],
    }}>
      <DialScale scale={scale} hot={hot} hotColor={hotColor} label={label ?? "VU"} />
      <Svg viewBox="0 0 220 112" className="absolute inset-0">
        <SvgPath d={line(level, 0, 109)} stroke={color ?? "#1B1917"} strokeWidth={2} fill="none" />
        <SvgPath d="M 72 113 Q 110 83 148 113 Z" fill="#22201B" />
      </Svg>
      {peak && <View className="absolute rounded-full border" style={{
        left: 194 * scale, top: 89 * scale, width: 9 * scale, height: 9 * scale,
        borderColor: "#44281D", backgroundColor: held > hot ? "#FF4517" : "#741A12",
      }} />}
      <View className="absolute inset-0 rounded-md" style={{ borderColor: "#242423", borderWidth: 4 * scale }} />
    </View>
  );
}

const DbScale = memo(function DbScale({ length, color }: { length: number; color: string }) {
  const size = length / 220;
  return (
    <View className="relative" style={{ width: length, height: 14 * size }}>
      {[-Infinity, -12, -6, -3, 0, 3].map((n) => (
        <Text className="absolute text-center font-bold" key={n} style={{
          width: 25 * size, left: Math.max(0, Math.min(length - 25 * size, length * dbPosition(n) - 12.5 * size)),
          fontSize: 10 * size, color,
        }}>{n === -Infinity ? "−∞" : n > 0 ? "+" + n : String(n)}</Text>
      ))}
    </View>
  );
});

function LedMeter({ level, held, hot, peak, length, trackColor, color, hotColor, label }: PanelProps) {
  const t = skin();
  const k = length / 220;
  const screen = trackColor ?? t.screen;
  const ink = color ?? t.readout;
  const warn = hotColor ?? t.danger;
  const cells = 30;
  const lit = Math.round(level * cells);
  const max = Math.max(0, Math.round(held * cells) - 1);
  const warm = Math.round(hot * 0.77 * cells);
  const red = Math.round(hot * cells);
  const w = 192 * k / cells;
  const h = 28 * k;
  return (
    <View className="items-center justify-center" style={{ width: length, height: 112 * k, backgroundColor: screen, borderRadius: t.radius, rowGap: 9 * k }}>
      <View className="flex-row justify-between items-center" style={{ width: 192 * k }}>
        <Text className="font-bold tracking-widest truncate" style={{ fontSize: 10 * k, color: ink, width: 100 * k }}>{label ?? "OUT"}</Text>
        <Text className="font-bold" style={{ fontSize: 13 * k, color: ink }}>{level ? (20 * Math.log10(level) + 3).toFixed(1) + " dB" : "−∞ dB"}</Text>
      </View>
      <View className="relative overflow-hidden" style={{ width: w * cells, height: h, backgroundColor: t.grid }}>
        <View className="absolute" style={{ top: 0, left: 0, width: lit * w, height: h, backgroundColor: ink }} />
        <View className="absolute" style={{ top: 0, left: warm * w, width: Math.max(0, Math.min(red, lit) - warm) * w, height: h, backgroundColor: t.warning }} />
        <View className="absolute" style={{ top: 0, left: red * w, width: Math.max(0, lit - red) * w, height: h, backgroundColor: warn }} />
        {peak && held > 0 && <View className="absolute" style={{ top: 0, left: max * w, width: w, height: h, backgroundColor: max >= red ? warn : ink }} />}
        <Svg className="absolute inset-0" viewBox="0 0 192 28">
          <SvgPath d={ledGaps} stroke={screen} strokeWidth={1.8} fill="none" />
        </Svg>
      </View>
      <DbScale length={192 * k} color={ink} />
    </View>
  );
}

const ledGaps = Array.from({ length: 29 }, (_, i) => `M ${rnd((i + 1) * 6.4)} 0 V 28`).join(" ");
