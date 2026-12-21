// Button — the pressable with hover/active states baked in.

import type { ReactNode } from "react";
import { View, Text } from "./primitives";
import { accentColor as themeAccent, skin } from "./theme";
import { pressable } from "./interaction";
import { cx } from "./cx";
import type { Style } from "./tw";

export interface ButtonProps {
  label?: string;
  children?: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  /** Optional state light. Bind it to the processor state or a local toggle. */
  lit?: boolean;
  /** solid (default) — filled; outline — bordered; ghost — text only. */
  variant?: "solid" | "outline" | "ghost";
  size?: "sm" | "md" | "lg";
  accentColor?: string;
  /** Text color for the solid variant (defaults to the theme's contrast color). */
  textColor?: string;
}

const SIZES = {
  sm: { pad: "px-3 py-[5]", text: 11 },
  md: { pad: "px-4 py-[8]", text: 12 },
  lg: { pad: "px-5 py-[11]", text: 13 },
} as const;

// Let JUCE paint the bevel on the existing node. Short gradients keep the
// rim and highlight sharp at any scale without an extra shadow bitmap.
const raised = [{
  gradientType: "linear",
  gradientStops: [
    { offset: 0, color: "#ffffff8a" },
    { offset: 0.08, color: "#ffffff25" },
    { offset: 0.82, color: "#00000016" },
    { offset: 0.9, color: "#00000030" },
    { offset: 0.94, color: "#00000064" },
    { offset: 1, color: "#00000087" },
  ],
}];
const recessed = [{
  gradientType: "linear",
  gradientStops: [
    { offset: 0, color: "#00000098" },
    { offset: 0.2, color: "#00000020" },
    { offset: 0.95, color: "#ffffff07" },
    { offset: 1, color: "#ffffff36" },
  ],
}];
const glass = [{
  gradientType: "linear", gradientAngle: 155, gradientFrom: "#ffffff29", gradientTo: "#ffffff00",
}];

export function keyFace(active: boolean): Style {
  const s = skin();
  if (s.physical) return {
    borderColor: "#09090ab0", borderWidth: 1,
    backgroundLayers: active ? recessed : raised,
  };
  if (s.name === "ether") return { backgroundLayers: glass };
  return {};
}

export function screenWell(): Style {
  const s = skin();
  if (s.physical) return { borderColor: "#08090ade", backgroundLayers: recessed };
  return { borderColor: s.line, ...keyFace(false) };
}

// Material of an unlit cap, independent of the case color. Steel and
// instrument have a light face, stealth and ember a dark one.
export function capColor(): string {
  const s = skin();
  switch (s.name) {
    case "instrument": return "#e5d9c2";
    case "steel": return "#dadde0";
    case "stealth": return "#3c434b";
    case "ember": return "#553529";
    default: return s.well;
  }
}

/** A pressable with sensible plugin styling — solid/outline/ghost. */
export function Button({
  label,
  children,
  onClick,
  disabled,
  lit,
  variant = "solid",
  size = "md",
  accentColor = themeAccent(),
  textColor,
}: ButtonProps) {
  const { pad, text } = SIZES[size];
  const s = skin();
  const themed = s.name !== "classic";
  const light = s.name === "standard" || s.name === "steel";
  const hardwareLamp = s.physical && lit !== undefined && variant === "solid";

  const className = cx(
    "flex-row items-center justify-center gap-2 rounded-lg",
    pad,
    disabled ? "opacity-40" : "cursor-pointer",
    !disabled && variant === "solid" && "hover:opacity-90 active:opacity-75",
    !disabled && variant !== "solid" && (light
      ? "hover:bg-black/5 active:bg-black/10"
      : "hover:bg-white/10 active:bg-white/15"),
    !disabled && s.physical && variant !== "ghost" && "active:translate-y-[1]",
    variant === "outline" && "border",
  );

  const style: Style =
    variant === "solid"
      ? { backgroundColor: hardwareLamp ? "#383b3e" : accentColor }
      : variant === "outline"
        ? { borderColor: accentColor }
        : {};

  if (themed) {
    style.borderRadius = s.radius;
    if (variant === "solid") Object.assign(style, keyFace(false));
    if (variant === "outline" && s.physical) {
      style.backgroundColor = s.panel;
      style.backgroundLayers = raised;
    }
  }
  const contrast = hardwareLamp ? "#ffffff" : themed ? s.onAccent : "#09090b";
  const color = variant === "solid" ? textColor ?? contrast : accentColor;
  const signal = accentColor === s.accent ? s.readout : accentColor;

  return (
    <View className={className} style={style} {...pressable(onClick, disabled)}>
      {lit !== undefined && (
        <View
          className="rounded-full"
          style={{
            width: 9, height: 9, backgroundColor: color, opacity: lit || s.physical ? 1 : 0.28,
            ...(s.physical ? {
              borderWidth: 1, borderColor: "#0a0b0d",
              gradientType: "radial", gradientFrom: lit ? "#ffffff" : "#654a38",
              gradientVia: lit ? signal : "#261e19", gradientTo: "#110d0a",
            } : {}),
          }}
        />
      )}
      {label !== undefined ? (
        <Text className="font-bold tracking-wide" style={{ fontSize: text, color }}>
          {label}
        </Text>
      ) : null}
      {children}
    </View>
  );
}
