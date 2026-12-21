import { memo } from "react";
import { Svg, SvgPath, View, type CommonProps } from "./primitives";
import { skin } from "./theme";

/** A themed panel that also supplies the editor background and default text contrast. */
export function ThemePanel({ className = "", style, ...rest }: CommonProps) {
  const s = skin();
  return (
    <View {...rest} className={"w-full h-full " + className} style={{
      backgroundColor: s.background,
      ...(s.name === "classic" ? {} : {
        gradientType: s.name === "ether" || s.name === "neon" ? "radial" : "linear",
        gradientAngle: 148,
        gradientFrom: s.name === "ether" ? "#533076" : s.panel,
        gradientTo: s.background,
      }),
      ...style,
    }} />
  );
}

// Precompute all spoke geometry once. A 40-LED display uses two paths, even while dragging.
const spokes = (inner: number, outer: number) => Array.from({ length: 41 }, (_, i) => {
  const theta = (i * 6.75 - 135) * Math.PI / 180;
  const point = (r: number) => (50 + r * Math.sin(theta)).toFixed(2) + " " + (50 - r * Math.cos(theta)).toFixed(2);
  return "M " + point(i % 4 === 0 ? inner - 1.4 : inner) + " L " + point(outer);
});
const led = spokes(40, 48);
const ticks = spokes(45.5, 49).join(" ");
const unlit = led.join(" ");

export function DigitalDial({ value, color, track, bipolar, hardware, size }: {
  value: number; color: string; track: string; bipolar?: boolean; hardware?: boolean; size: number;
}) {
  const s = skin();
  const neon = s.name === "neon";
  const drafting = s.name === "blueprint";
  const glass = s.name === "ether";
  const center = bipolar ? 0 : -135;
  const angle = value * 270 - 135;
  const end = Math.round(value * led.length);
  const start = bipolar ? 20 : 0;
  const inset = size * (drafting ? 0.12 : 0.087);
  return (
    <>
      <Svg className="absolute inset-0" viewBox="0 0 100 100">
        <SvgPath d={neon ? unlit : ticks} fill="none" stroke={neon ? track : s.muted} strokeWidth={neon ? 3.3 : 0.8} />
        {neon && end !== start && <SvgPath d={led.slice(Math.min(start, end), Math.max(start, end)).join(" ")}
          fill="none" strokeWidth={3.3} stroke={color} />}
        {drafting && <SvgPath d="M 14 50 H 4 M 86 50 H 96 M 50 4 V 14 M 50 86 V 96"
          stroke={s.readout} strokeWidth={1.2} fill="none" />}
      </Svg>
      {!neon && <View className="absolute rounded-full" style={{
        top: inset, left: inset, right: inset, bottom: inset,
        arcTrackColor: track, arcColor: color, arcStart: -135, arcEnd: 135,
        arcValueStart: Math.min(center, angle), arcValueEnd: Math.max(center, angle),
        arcThickness: Math.max(1.7, size * (drafting ? 0.022 : 0.06)),
      }} />}
      {(hardware || !neon) && <View className="absolute inset-0 items-center" style={{ rotate: angle }}>
        <View style={{
          width: size * (hardware ? 0.044 : 0.072), height: size * (hardware ? 0.175 : 0.072),
          marginTop: inset - size * 0.012, borderRadius: hardware ? 2 : size,
          backgroundColor: hardware || drafting ? color : s.text,
          ...(glass ? { backgroundColor: "#FFFFFF", shadowColor: color, shadowRadius: 6 } : {}),
        }} />
      </View>}
    </>
  );
}

export function DigitalFader({ value, length, vertical, color, track, bar }: {
  value: number; length: number; vertical?: boolean; color: string; track: string; bar?: boolean;
}) {
  const s = skin();
  const neon = s.name === "neon";
  const mark = bar || neon || s.name === "blueprint";
  const along = mark ? 5 : 16;
  const across = mark ? 22 : 16;
  const point = 8 + value * (length - 16);
  const box = (x: number, y: number, w: number, h: number): Record<string, number> =>
    vertical ? { bottom: x, left: y, height: w, width: h } : { left: x, top: y, width: w, height: h };
  return (
    <>
      <View className="absolute rounded-full" style={{ ...box(8, 9, length - 16, 6), backgroundColor: track }} />
      <View className="absolute rounded-full" style={{ ...box(8, 9, point - 8, 6), backgroundColor: color }} />
      {neon && <Svg className="absolute inset-0" viewBox={vertical ? "0 0 24 160" : "0 0 160 24"}>
        <SvgPath d={vertical ? dividersY : dividersX} fill="none" stroke={s.panel} strokeWidth={1.7} />
      </Svg>}
      <View className="absolute" style={{
        ...box(point - along / 2, 12 - across / 2, along, across),
        backgroundColor: mark ? color : s.name === "ether" ? "#FFFFFF" : s.text,
        borderRadius: mark ? 1 : 8,
        ...(mark ? {} : { borderWidth: 2, borderColor: color }),
        ...(s.name === "ether" || neon ? { shadowColor: color, shadowRadius: 5 } : {}),
      }} />
    </>
  );
}
const dividersX = Array.from({ length: 23 }, (_, i) => "M " + (14 + i * 6) + " 8 v 8").join(" ");
const dividersY = Array.from({ length: 23 }, (_, i) => "M 8 " + (14 + i * 6) + " h 8").join(" ");

const grid = Array.from({ length: 7 }, (_, i) => {
  const p = (i + 1) * 12.5;
  return "M " + p + " 0 v 100 M 0 " + p + " h 100";
}).join(" ");

export const PadGrid = memo(function PadGrid({ color }: { color: string }) {
  return (
    <Svg className="absolute inset-0" viewBox="0 0 100 100">
      <SvgPath d={grid} fill="none" stroke={color} strokeWidth={0.55} />
    </Svg>
  );
});
