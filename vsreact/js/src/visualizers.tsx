// Audio visualizers — bar-based displays fed by arrays of values
// (typically sent from C++ via useNativeEvent). For audio-rate scopes,
// host a juce::Component with <NativeView>; these cover the JS-rate
// cases: spectrum bars, envelope history, waveform overviews.

import { useEffect, useState } from "react";
import { Svg, SvgPath, View, Text } from "./primitives";
import { accentColor as themeAccent, skin } from "./theme";

const bufferLength = (n: number) => Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v || 0));

/** Pure rolling-window step (exported for tests): drop the oldest, push
    the newest, pad with zeros to `length`. */
export function pushRolling(previous: number[], value: number, length: number): number[] {
  const n = bufferLength(length);
  if (n === 0) return [];
  const next = new Array<number>(n);
  const copy = Math.min(n - 1, previous.length);
  const pad = n - 1 - copy;
  if (pad > 0) next.fill(0, 0, pad);
  for (let i = 0; i < copy; i++) next[pad + i] = previous[previous.length - copy + i];
  next[n - 1] = value;
  return next;
}

/** A rolling window of the last `length` values — turns a live scalar
    (meter level, envelope) into data for <Waveform>/<Bars> history. Pass
    a changing sampleKey to include repeated values from a timed feed. */
export function useRollingBuffer(value: number, length = 64, sampleKey?: unknown): number[] {
  const [buffer, setBuffer] = useState<number[]>(() => Array(bufferLength(length)).fill(0));

  useEffect(() => {
    setBuffer((previous) =>
      previous.length === bufferLength(length) && previous.every((v) => v === value)
        ? previous
        : pushRolling(previous, value, length),
    );
  }, [value, length, sampleKey]);

  return buffer;
}

export interface BarsProps {
  /** One bar per entry, 0..1. */
  values: number[];
  width?: number;
  height?: number;
  /** Gap between bars. Default 2. */
  gap?: number;
  /** Bars at or above this turn hot. Default 0.85; 1 disables. */
  hotFrom?: number;
  trackColor?: string;
  color?: string;
  hotColor?: string;
  label?: string;
}

/** Bottom-anchored bars — spectrum analyzers, band meters. */
export function Bars({
  values,
  width = 160,
  height = 60,
  gap = 2,
  hotFrom = 0.85,
  trackColor = skin().name === "classic" ? "#141714" : skin().screen,
  color = skin().name === "classic" ? themeAccent() : skin().readout,
  hotColor = skin().name === "classic" ? "#FF4545" : skin().danger,
  label,
}: BarsProps) {
  const bars = skin().name !== "classic" || values.length > 32 ? (
    <StripPlot {...{ values, width, height, gap, hotFrom, trackColor, color, hotColor }} />
  ) : (
    <View
      className="flex-row items-end rounded overflow-hidden px-[2]"
      style={{ width, height, backgroundColor: trackColor, columnGap: gap }}
    >
      {values.map((value, index) => {
        const level = clamp01(value);
        return (
          <View
            key={index}
            className="flex-1 rounded-[1]"
            style={{
              height: Math.max(1, level * (height - 4)),
              backgroundColor: hotFrom < 1 && level >= hotFrom ? hotColor : color,
            }}
          />
        );
      })}
    </View>
  );

  if (label === undefined) return bars;

  return (
    <View className="items-center gap-2">
      {bars}
      <Text className="text-faint text-[10] font-bold tracking-widest">{label}</Text>
    </View>
  );
}

export interface WaveformProps {
  /** Signed audio samples, −1..1. In bars mode only the magnitude is used. */
  mode?: "scope" | "bars";
  values: number[];
  width?: number;
  height?: number;
  gap?: number;
  trackColor?: string;
  color?: string;
  /** Draw the centre line. Default true. */
  centerLine?: boolean;
  centerLineColor?: string;
  label?: string;
}

/** Scope trace or centre-mirrored overview. */
export function Waveform({
  values,
  width = 160,
  height = 60,
  gap = 2,
  trackColor = skin().name === "classic" ? "#141714" : skin().screen,
  color = skin().name === "classic" ? themeAccent() : skin().readout,
  centerLine = true,
  centerLineColor = skin().name === "classic" ? "#FFFFFF22" : skin().grid,
  mode = skin().name === "classic" ? "bars" : "scope",
  label,
}: WaveformProps) {
  const wave = mode === "scope" ? (
    <View className="relative overflow-hidden" style={{ width, height, backgroundColor: trackColor, borderRadius: skin().radius }}>
      <Svg className="absolute inset-0" viewBox={`0 0 ${width} ${height}`}>
        <SvgPath d={grid(width, height)} fill="none" stroke={skin().grid} />
        {centerLine && <SvgPath d={`M 0 ${height / 2} H ${width}`} fill="none" stroke={centerLineColor} strokeWidth={2} />}
        <SvgPath d={scopeTrace(values, width, height)} fill="none" stroke={color} strokeWidth={1.8} strokeJoin="round" />
      </Svg>
    </View>
  ) : skin().name !== "classic" || values.length > 32 ? (
    <StripPlot {...{ values, width, height, gap, trackColor, color, centerLine, centerLineColor }} mirrored />
  ) : (
    <View
      className="relative flex-row items-center rounded overflow-hidden px-[2]"
      style={{ width, height, backgroundColor: trackColor, columnGap: gap }}
    >
      {centerLine ? (
        <View
          className="absolute left-0 right-0 h-[1]"
          style={{ top: height / 2, backgroundColor: centerLineColor }}
        />
      ) : null}
      {values.map((value, index) => (
        <View
          key={index}
          className="flex-1 rounded-[1]"
          style={{
            height: Math.max(1, Math.min(1, Math.abs(value)) * (height - 4)),
            backgroundColor: color,
          }}
        />
      ))}
    </View>
  );

  if (label === undefined) return wave;

  return (
    <View className="items-center gap-2">
      {wave}
      <Text className="text-faint text-[10] font-bold tracking-widest">{label}</Text>
    </View>
  );
}

const round = (v: number) => Math.round(v * 10) / 10;

function grid(width: number, height: number) {
  let d = "";
  for (let x = 1; x < 10; x++) d += `M ${round(x * width / 10)} 0 V ${height} `;
  for (const y of [0.25, 0.75]) d += `M 0 ${round(y * height)} H ${width} `;
  return d;
}

// Bound the amount of geometry sent across the bridge by the display
// resolution. Keep both extremes of every bucket, including short transients.
function scopeTrace(values: number[], width: number, height: number): string {
  const n = values.length;
  const count = Math.min(n, Math.max(2, Math.ceil(width)));
  const y = (v: number) => round(height / 2 - Math.max(-1, Math.min(1, v || 0)) * (height / 2 - 2));
  let d = "";
  for (let i = 0; i < count; i++) {
    const first = Math.floor(i * n / count);
    const end = Math.floor((i + 1) * n / count);
    let low = first, high = first;
    for (let j = first + 1; j < end; j++) {
      if (values[j] < values[low]) low = j;
      if (values[j] > values[high]) high = j;
    }
    const x = round(i * width / Math.max(1, count - 1));
    d += `${i ? "L" : "M"} ${x} ${y(values[Math.min(low, high)])} `;
    if (low !== high) d += `V ${y(values[Math.max(low, high)])} `;
  }
  return count === 1 ? d + "H " + width : d;
}

// Static grid and up to three paths per spectrum, independent of FFT size.
// Replacing one Yoga node per bin also lets the host paint without relayout.
function StripPlot({ values, width, height, gap, color, trackColor, hotFrom = 1, hotColor,
  mirrored, centerLine, centerLineColor }: Required<Pick<BarsProps,
    "values" | "width" | "height" | "gap" | "color" | "trackColor">> &
    Pick<BarsProps, "hotFrom" | "hotColor"> & Pick<WaveformProps, "centerLine" | "centerLineColor"> &
    { mirrored?: boolean }) {
  const t = skin();
  const count = Math.min(values.length, Math.max(1, Math.floor(width - 4)));
  const step = (width - 4) / Math.max(1, count);
  const barWidth = Math.max(1, step - Math.max(0, gap));
  let cool = "", hot = "", peaks = "";
  for (let i = 0; i < count; i++) {
    let value = 0;
    const end = Math.floor((i + 1) * values.length / count);
    for (let j = Math.floor(i * values.length / count); j < end; j++) {
      value = Math.max(value, (mirrored ? Math.abs(values[j]) : values[j]) || 0);
    }
    const level = clamp01(value);
    const h = Math.max(1, round(level * (height - 4)));
    const x = round(2 + (i + 0.5) * step);
    const top = round(mirrored ? (height - h) / 2 : height - 2 - h);
    const path = `M ${x} ${top} v ${h} `;
    if (hotFrom < 1 && level >= hotFrom) hot += path;
    else cool += path;
    if (!mirrored && top >= 3 && h >= 3 && barWidth >= 3) peaks += `M ${x} ${top - 3} v 1.5 `;
  }
  return (
    <View className="relative overflow-hidden" style={{ width, height, backgroundColor: trackColor, borderRadius: t.radius }}>
      <Svg className="absolute inset-0" viewBox={`0 0 ${width} ${height}`}>
        <SvgPath d={grid(width, height)} fill="none" stroke={t.grid} />
        {centerLine && <SvgPath d={`M 0 ${height / 2} H ${width}`} fill="none" stroke={centerLineColor} />}
        <SvgPath d={cool} fill="none" stroke={color} strokeWidth={barWidth} />
        <SvgPath d={hot} fill="none" stroke={hotColor} strokeWidth={barWidth} />
        <SvgPath d={peaks} fill="none" stroke={t.warning} strokeWidth={barWidth} />
      </Svg>
    </View>
  );
}
