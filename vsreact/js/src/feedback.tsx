// Feedback components — determinate progress and the indeterminate
// spinner, both painted natively.

import { useState } from "react";
import { View, Text } from "./primitives";
import { accentColor as themeAccent, skin } from "./theme";
import { useInterval } from "./hooks";

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export interface ProgressBarProps {
  /** 0..1. */
  value: number;
  width?: number;
  height?: number;
  /** Renders "42%" alongside the bar. Default false. */
  showPercent?: boolean;
  /** Unknown duration — a segment sweeps the track and `value` is
      ignored. Default false. */
  indeterminate?: boolean;
  trackColor?: string;
  color?: string;
  label?: string;
}

/** A determinate progress bar — downloads, renders, analysis passes. */
export function ProgressBar({
  value,
  width = 200,
  height = 8,
  showPercent = false,
  indeterminate = false,
  trackColor = skin().name === "classic" ? "#2A2F27" : skin().track,
  color = themeAccent(),
  label,
}: ProgressBarProps) {
  const level = clamp01(value || 0);
  const t = skin();
  const radius = t.name === "classic" ? height / 2 : Math.min(t.radius, height / 2);

  // The indeterminate sweep: a 30%-width segment marching left → right.
  const [sweep, setSweep] = useState(0);
  useInterval(() => setSweep((t) => (t + 0.036) % 1), indeterminate ? 32 : null);
  const segment = width * 0.3;

  const bar = (
    <View className="flex-row items-center gap-3">
      <View
        className="rounded-full overflow-hidden relative"
        style={{ width, height, backgroundColor: trackColor, borderRadius: radius }}
      >
        {indeterminate ? (
          <View
            className="rounded-full absolute"
            style={{
              borderRadius: radius,
              left: sweep * (width + segment) - segment,
              top: 0,
              width: segment,
              height,
              backgroundColor: color,
            }}
          />
        ) : (
          <View
            className="rounded-full"
            style={{ width: level * width, height, backgroundColor: color, borderRadius: radius }}
          />
        )}
        {t.physical && height >= 6 && (
          <View className="absolute inset-0" style={{ borderRadius: radius,
            backgroundLayers: [{ gradientType: "linear", gradientStops: [
              {offset: 0, color: "#00000044"}, {offset: 0.35, color: "#FFFFFF48"},
              {offset: 0.6, color: "#FFFFFF00"}, {offset: 1, color: "#00000044"},
            ] }],
          }} />
        )}
      </View>
      {showPercent && !indeterminate ? (
        <Text className="text-faint text-[11] font-bold" style={{ width: 34, color: t.text }}>
          {`${Math.round(level * 100)}%`}
        </Text>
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

export interface SpinnerProps {
  /** Diameter. Default 28. */
  size?: number;
  thickness?: number;
  color?: string;
  trackColor?: string;
  /** Degrees per 16ms tick. Default 9 (~ one turn / 0.64s). */
  speed?: number;
}

/** An indeterminate spinner — a 100° arc chasing its own tail. */
export function Spinner({
  size = 28,
  thickness,
  color = themeAccent(),
  trackColor = skin().name === "classic" ? "#FFFFFF14" : skin().track,
  speed = 9,
}: SpinnerProps) {
  const [angle, setAngle] = useState(0);
  useInterval(() => setAngle((a) => (a + 2 * speed) % 360), speed ? 32 : null);
  const inner = size * 0.57;

  return (
    <View
      style={{
        width: size,
        height: size,
        arcTrackColor: trackColor,
        arcColor: color,
        arcStart: 0,
        arcEnd: 360,
        arcValueStart: angle,
        arcValueEnd: angle + 100,
        arcThickness: thickness ?? Math.max(2.5, size * 0.09),
      }}
    >
      {size >= 24 && skin().name !== "classic" && (
        <View className="absolute opacity-60" style={{
          top: (size - inner) / 2, left: (size - inner) / 2, width: inner, height: inner,
          arcTrackColor: "#00000000", arcColor: color, arcStart: 0, arcEnd: 360,
          arcValueStart: angle + 185, arcValueEnd: angle + 260,
          arcThickness: Math.max(1, size * 0.045),
        }} />
      )}
    </View>
  );
}
