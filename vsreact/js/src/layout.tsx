// Workspace structure — tabs for multi-page plugin UIs and the
// disclosure row for collapsible settings sections.

import { useState, type ReactNode } from "react";
import { pressable, choiceNavigation } from "./interaction";
import { View, Text, Svg, SvgPath } from "./primitives";
import { accentColor as themeAccent, skin } from "./theme";
import { keyFace } from "./button";

const clampIndex = (i: number, count: number) => Math.min(Math.max(0, count - 1), Math.max(0, Math.round(i)));

export interface TabsProps {
  labels: string[];
  /** Controlled active tab; omit to let Tabs manage it. */
  index?: number;
  /** Starting tab when uncontrolled. Default 0. */
  defaultIndex?: number;
  onChange?: (index: number) => void;
  /** Fixed width; defaults to content width. */
  width?: number;
  /** Space between the bar and the panel. Default 12. */
  gap?: number;
  accentColor?: string;
  textColor?: string;
  activeTextColor?: string;
  trackColor?: string;
  /** One panel per label (a lone child works for label-driven UIs). */
  children?: ReactNode | ReactNode[];
}

/** The page switcher — MAIN / FX / SETTINGS. A themed tab bar with an
    underline indicator; renders the active panel below it. */
export function Tabs({
  labels,
  index,
  defaultIndex = 0,
  onChange,
  width,
  gap = 12,
  accentColor = themeAccent(),
  textColor,
  activeTextColor,
  trackColor,
  children,
}: TabsProps) {
  const [internal, setInternal] = useState(defaultIndex);
  const current = clampIndex(index ?? internal, labels.length);
  const s = skin();
  const themed = s.name !== "classic";

  const select = (i: number) => {
    if (index === undefined) setInternal(i);
    onChange?.(i);
  };

  const panels: ReactNode[] = Array.isArray(children) ? children : children !== undefined ? [children] : [];

  return (
    <View style={width !== undefined ? { width } : undefined}>
      <View className="flex-row relative" style={{ columnGap: 4 }} {...choiceNavigation(current, labels.length, select)}>
        <View className="absolute left-0 right-0 h-[1]"
          style={{ bottom: 0, backgroundColor: trackColor ?? (themed ? s.line : "#FFFFFF14") }} />
        {labels.map((label, i) => (
          <View
            key={`${label}-${i}`}
            className={`items-center cursor-pointer rounded px-2 pt-2 ${themed ? "hover:bg-accent/10" : "hover:bg-white/10"}`}
            style={{
              ...(width !== undefined ? { flexGrow: 1, flexShrink: 1, flexBasis: 0 } : {}),
              ...(themed ? {
                backgroundColor: i === current ? s.well : s.panel, borderRadius: s.radius,
                ...keyFace(i === current),
              } : {}),
            }}
            onClick={() => select(i)}
          >
            <Text
              className="truncate text-[11] font-bold tracking-wider"
              style={{ color: i === current ? activeTextColor ?? s.text : textColor ?? (themed ? s.muted : "#a1a1aa") }}
            >
              {label}
            </Text>
            <View
              className="rounded-full self-stretch"
              style={{
                height: 2,
                marginTop: 6,
                backgroundColor: i === current ? accentColor : "#00000000",
              }}
            />
          </View>
        ))}
      </View>
      {panels.length > 0 ? (
        <View style={{ marginTop: gap }}>{panels[Math.min(current, panels.length - 1)]}</View>
      ) : null}
    </View>
  );
}

export interface DisclosureProps {
  title: string;
  /** Controlled open state; omit to let Disclosure manage it. */
  open?: boolean;
  /** Starting state when uncontrolled. Default false. */
  defaultOpen?: boolean;
  onChange?: (open: boolean) => void;
  width?: number;
  textColor?: string;
  accentColor?: string;
  children?: ReactNode;
}

/** A collapsible section row — "ADVANCED", "MODULATION". Click the
    header to fold the content in and out. */
export function Disclosure({
  title,
  open,
  defaultOpen = false,
  onChange,
  width,
  textColor,
  accentColor = themeAccent(),
  children,
}: DisclosureProps) {
  const [internal, setInternal] = useState(defaultOpen);
  const isOpen = open ?? internal;
  const s = skin();
  const themed = s.name !== "classic";

  const toggle = () => {
    if (open === undefined) setInternal(!isOpen);
    onChange?.(!isOpen);
  };

  return (
    <View style={width !== undefined ? { width } : undefined}>
      <View
        className={`flex-row items-center gap-2 cursor-pointer rounded py-1 ${themed ? "px-2 hover:bg-accent/10" : "hover:bg-white/10"}`}
        style={themed ? { borderRadius: s.radius, backgroundColor: s.panel, ...keyFace(isOpen) } : undefined}
        {...pressable(toggle)}
      >
        <Svg viewBox="0 0 12 12" className="w-[10] h-[10]">
          <SvgPath d={isOpen ? "M 1 4 L 6 9 L 11 4" : "M 4 1 L 9 6 L 4 11"}
            stroke={accentColor} strokeWidth={2} fill="none" strokeCap="round" strokeJoin="round" />
        </Svg>
        <Text className="truncate text-[11] font-bold tracking-widest" style={{ color: textColor ?? (themed ? s.text : "#a1a1aa") }}>
          {title}
        </Text>
      </View>
      {isOpen ? <View className="pt-2 pl-5">{children}</View> : null}
    </View>
  );
}
