// The built-in VST controls — knobs, sliders, toggles, XY pads, segmented
// switches — drawn by the VSReacT painter and driven by drag gestures.
// Each has a Param* variant bound to an APVTS parameter.

import { useEffect, useRef, useState } from "react";
import { View, Text, Image } from "./primitives";
import { registerImage } from "./images";
import { faderTravel, PhysicalDial, PhysicalFader, type HardwareFinish } from "./physical";
import { DigitalDial, DigitalFader, PadGrid } from "./instruments";
import { keyFace } from "./button";
import { skin, accentColor as themeAccent } from "./theme";
import { KnobFace, knobTextPlacement, type KnobVariant } from "./knobskins";
import type { DragEventPayload, WheelEventPayload } from "./primitives";
import { useParameter, useParameterList } from "./parameters";
import type { ParameterHandle } from "./parameters";
import { useSpring } from "./animation";
import { useLayoutRect } from "./hooks";
import { choiceNavigation, padNavigation, pressable, rangeNavigation } from "./interaction";
import { ChoiceMenu } from "./menu";
import { useOverlay } from "./overlay";

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Vertical-drag-to-value mapping shared by Knob (and tested in isolation). */
export function dragToValue(startValue: number, dy: number, sensitivity = 0.005): number {
  return clamp01(startValue - dy * sensitivity);
}

export interface ParamGestureOptions {
  /** Normalized value change per drag pixel (see dragToValue). Default 0.005. */
  sensitivity?: number;
  /** Normalized value change per wheel notch fraction; 0 disables. Default 0.03. */
  wheelStep?: number;
  /** Double-click reset target (normalized). Defaults to the parameter's
      host-reported defaultValue; null disables the reset. */
  resetTo?: number | null;
}

/**
 * The headless half of a knob: the handler set that binds a drag surface to an
 * APVTS parameter — vertical drag inside a begin/end automation gesture,
 * double-click reset, wheel nudge. Spread the result onto any View (typically
 * an invisible hit zone over reference art):
 *
 *   const p = useParameter("gain");
 *   <View style={...} {...useParamGestures(p)} />
 *
 * Hosts need the begin/end bracket for automation, and it is easy to omit when
 * hand-wiring — this hook is the one place that gets it right.
 */
export function useParamGestures(p: ParameterHandle, opts: ParamGestureOptions = {}) {
  const { sensitivity = 0.005, wheelStep = 0.03, resetTo } = opts;
  const start = useRef(0);
  const tap = (target: number) => {
    p.begin();
    p.set(clamp01(target));
    p.end();
  };
  return {
    ...rangeNavigation(p.value, tap, false, resetTo === null ? undefined : resetTo ?? p.defaultValue),
    onDragStart: () => {
      start.current = p.value;
      p.begin();
    },
    onDrag: (e: DragEventPayload) => p.set(dragToValue(start.current, (e.controlDy ?? e.dy), sensitivity)),
    onDragEnd: () => p.end(),
    onDoubleClick: resetTo === null ? undefined : () => tap(resetTo ?? p.defaultValue),
    onWheel: wheelStep === 0 ? undefined : (e: WheelEventPayload) => tap(p.value + e.dy * wheelStep),
  };
}

export { sliderKeyTarget } from "./interaction";

const ARC_START = -135;
const ARC_END = 135;

export interface KnobProps {
  /** Optional rendered hardware from @vsreact/core/hardware. */
  finish?: HardwareFinish;
  value: number; // normalized 0..1
  text?: string;
  label?: string;
  size?: number;
  disabled?: boolean;
  /** Double-click resets to this (DAW convention). */
  defaultValue?: number;
  /** Value arc sweeps from 12 o'clock instead of the left stop — for
      centre-based parameters like pan. */
  bipolar?: boolean;
  /** Value change per wheel notch fraction. 0 disables. Default 0.4. */
  wheelSensitivity?: number;
  /** Which face to paint — the skins from the site's component gallery.
      "arc" (the default) is the classic flat arc with the value inside;
      the physical faces put the value under the face. Gestures, reset,
      wheel and keyboard behave identically on every variant. */
  variant?: KnobVariant;
  trackColor?: string;
  valueColor?: string;
  onChange: (value: number) => void;
  onBegin?: () => void;
  onEnd?: () => void;
}

export function Knob({
  finish,
  value,
  text,
  label,
  size = 64,
  disabled,
  defaultValue,
  bipolar,
  wheelSensitivity = 0.4,
  variant,
  trackColor = skin().name === "classic" ? "#2A2F27" : skin().track,
  valueColor = themeAccent(),
  onChange,
  onBegin,
  onEnd,
}: KnobProps) {
  const startValue = useRef(0);
  const clamped = clamp01(value);
  const angle = ARC_START + (ARC_END - ARC_START) * clamped;
  const center = (ARC_START + ARC_END) / 2;
  // An explicit variant can opt out of a preset's physical artwork.
  const digital = !variant && !finish && !skin().physical && skin().name !== "classic";
  if (!variant) finish ??= skin().finish;
  variant ??= "arc";
  const compact = digital && size <= 62;
  const textInside = !finish && !compact && knobTextPlacement(variant) === "inside";

  const nudge = (target: number) => {
    onBegin?.();
    onChange(clamp01(target));
    onEnd?.();
  };

  // "arc" keeps its native arc keys; every other face is a KnobFace tree.
  const arcStyle: Record<string, number | string> =
    !finish && !digital && variant === "arc"
      ? {
          arcTrackColor: trackColor,
          arcColor: valueColor,
          arcStart: ARC_START,
          arcEnd: ARC_END,
          arcValueStart: bipolar ? Math.min(center, angle) : ARC_START,
          arcValueEnd: bipolar ? Math.max(center, angle) : angle,
          arcThickness: Math.max(3, size * 0.08),
        }
      : {};

  return (
    <View className={compact ? "items-center gap-[3]" : "items-center gap-2"}>
      <View
        className={`items-center justify-center ${disabled ? "opacity-40" : "cursor-pointer"}`}
        style={{
          width: size,
          height: size,
          ...arcStyle,
        }}
        onDragStart={
          disabled
            ? undefined
            : () => {
                startValue.current = clamped;
                onBegin?.();
              }
        }
        onDrag={disabled ? undefined : (e) => onChange(dragToValue(startValue.current, (e.controlDy ?? e.dy)))}
        onDragEnd={disabled ? undefined : () => onEnd?.()}
        onDoubleClick={
          disabled || defaultValue === undefined ? undefined : () => nudge(defaultValue)
        }
        onWheel={
          disabled || wheelSensitivity === 0
            ? undefined
            : (e) => e.dy !== 0 && nudge(clamped + e.dy * wheelSensitivity)
        }
        {...rangeNavigation(clamped, nudge, disabled, defaultValue)}
      >
        {finish ? (
          <PhysicalDial finish={finish} size={size} angle={angle} ticks={false} bipolar={bipolar} color={valueColor} track={trackColor} />
        ) : digital ? (
          <DigitalDial value={clamped} size={size} bipolar={bipolar} color={valueColor} track={trackColor} />
        ) : variant !== "arc" ? (
          <KnobFace
            variant={variant}
            bipolar={bipolar}
            value={clamped}
            size={size}
            trackColor={trackColor}
            valueColor={valueColor}
          />
        ) : null}
        {text !== undefined && textInside ? (
          <Text
            className={`font-bold text-center ${variant === "neon" ? "" : "text-text"}`}
            style={{
              fontSize: Math.max(12, size * (variant === "gauge" ? 0.2 : 0.16)),
              // Sit clear of the blueprint dial's hub and pointer.
              ...(variant === "blueprint"
                ? { position: "absolute", left: 0, right: 0, top: "57%", fontSize: Math.max(9, size * 0.13) }
                : {}),
              ...(variant === "neon"
                ? { color: valueColor, textShadowColor: valueColor + "AA", textShadowRadius: 10 }
                : {}),
            }}
          >
            {text}
          </Text>
        ) : null}
      </View>
      {text !== undefined && ! textInside ? (
        <Text className="text-text font-bold text-center" style={{ fontSize: compact ? 11 : Math.max(12, size * 0.16) }}>
          {text}
        </Text>
      ) : null}
      {label !== undefined ? (
        <Text className="text-faint text-[11] font-bold tracking-wide">{label}</Text>
      ) : null}
    </View>
  );
}

export interface ParamKnobProps {
  /** Optional rendered hardware from @vsreact/core/hardware. */
  finish?: HardwareFinish;
  paramId: string;
  label?: string;
  size?: number;
  bipolar?: boolean;
  wheelSensitivity?: number;
  /** Face skin — see KnobProps.variant. */
  variant?: KnobVariant;
  trackColor?: string;
  valueColor?: string;
}

/** A Knob bound to an APVTS parameter — double-click resets to the
    host's default, the wheel nudges, gestures stay automation-safe. */
export function ParamKnob({ paramId, label, ...rest }: ParamKnobProps) {
  const param = useParameter(paramId);

  return (
    <Knob
      value={param.value}
      text={param.text}
      label={label ?? param.name.toUpperCase()}
      defaultValue={param.defaultValue}
      onChange={param.set}
      onBegin={param.begin}
      onEnd={param.end}
      {...rest}
    />
  );
}

export interface SliderProps {
  /** Optional rendered hardware from @vsreact/core/hardware. */
  finish?: HardwareFinish;
  value: number; // normalized 0..1
  /** Track length when horizontal (default 160). */
  width?: number;
  /** Track length when vertical (default 160). */
  height?: number;
  /** Vertical fader — drag up for more, fill rises from the bottom. */
  vertical?: boolean;
  /** Flat hardware-style bar thumb instead of the dot. */
  barThumb?: boolean;
  label?: string;
  disabled?: boolean;
  /** Double-click resets to this (DAW convention). */
  defaultValue?: number;
  /** Value change per wheel notch fraction. 0 disables. Default 0.4. */
  wheelSensitivity?: number;
  trackColor?: string;
  valueColor?: string;
  onChange: (value: number) => void;
  onBegin?: () => void;
  onEnd?: () => void;
}

export function Slider({
  finish,
  value,
  width = 160,
  height = 160,
  vertical,
  barThumb,
  label,
  disabled,
  defaultValue,
  wheelSensitivity = 0.4,
  trackColor = skin().name === "classic" ? "#2A2F27" : skin().track,
  valueColor = themeAccent(),
  onChange,
  onBegin,
  onEnd,
}: SliderProps) {
  finish ??= skin().finish;
  const startValue = useRef(0);
  const clamped = clamp01(value);

  const onDragStart = disabled
    ? undefined
    : () => {
        startValue.current = clamped;
        onBegin?.();
      };
  const onDragEnd = disabled ? undefined : () => onEnd?.();

  const nudge = (target: number) => {
    onBegin?.();
    onChange(clamp01(target));
    onEnd?.();
  };
  const onDoubleClick =
    disabled || defaultValue === undefined ? undefined : () => nudge(defaultValue);
  const onWheel =
    disabled || wheelSensitivity === 0
      ? undefined
      : (e: { dy: number }) => e.dy !== 0 && nudge(clamped + e.dy * wheelSensitivity);
  const navigation = rangeNavigation(clamped, nudge, disabled, defaultValue);

  if (finish || skin().name !== "classic") {
    const thickness = finish ? 42 : 24;
    const w = vertical ? thickness : Math.max(20, width);
    const h = vertical ? Math.max(20, height) : thickness;
    const length = vertical ? h : w;
    const travel = finish ? faderTravel(length, thickness) : length - 16;
    return (
      <View className="items-center gap-2">
        <View
          className={disabled ? "opacity-40" : "cursor-pointer"}
          style={{ width: w, height: h }}
          onDragStart={onDragStart}
          onDrag={disabled ? undefined : (e) => onChange(clamp01(startValue.current + (vertical ? -(e.controlDy ?? e.dy) : (e.controlDx ?? e.dx)) / travel))}
          onDragEnd={onDragEnd}
          onDoubleClick={onDoubleClick}
          onWheel={onWheel}
          {...navigation}
        >
          {finish
            ? <PhysicalFader finish={finish} width={w} height={h} vertical={vertical} value={clamped} />
            : <DigitalFader length={length} vertical={vertical} bar={barThumb} value={clamped} color={valueColor} track={trackColor} />}
        </View>
        {label !== undefined ? <Text className="text-faint text-[11] font-bold tracking-wide">{label}</Text> : null}
      </View>
    );
  }

  if (vertical) {
    return (
      <View className="items-center gap-2">
        <View
          className={`w-[18] relative ${disabled ? "opacity-40" : "cursor-pointer"}`}
          style={{ height }}
          onDragStart={onDragStart}
          onDrag={disabled ? undefined : (e) => onChange(clamp01(startValue.current - (e.controlDy ?? e.dy) / height))}
          onDragEnd={onDragEnd}
          onDoubleClick={onDoubleClick}
          onWheel={onWheel}
          {...navigation}
        >
          <View
            className="absolute w-[4] rounded-full left-[7] top-0 bottom-0"
            style={{ backgroundColor: trackColor }}
          />
          <View
            className="absolute w-[4] rounded-full left-[7] bottom-0"
            style={{ height: clamped * height, backgroundColor: valueColor }}
          />
          {barThumb ? (
            <View
              className="absolute w-[18] h-[5] rounded-[2] left-0"
              style={{ top: (1 - clamped) * (height - 5), backgroundColor: valueColor }}
            />
          ) : (
            <View
              className="absolute w-[12] h-[12] rounded-full left-[3]"
              style={{ top: (1 - clamped) * (height - 12), backgroundColor: valueColor }}
            />
          )}
        </View>
        {label !== undefined ? (
          <Text className="text-faint text-[11] font-bold tracking-wide">{label}</Text>
        ) : null}
      </View>
    );
  }

  return (
    <View className="gap-2">
      <View
        className={`h-[18] justify-center relative ${disabled ? "opacity-40" : "cursor-pointer"}`}
        style={{ width }}
        onDragStart={onDragStart}
        onDrag={disabled ? undefined : (e) => onChange(clamp01(startValue.current + (e.controlDx ?? e.dx) / width))}
        onDragEnd={onDragEnd}
        onDoubleClick={onDoubleClick}
        onWheel={onWheel}
        {...navigation}
      >
        <View className="h-[4] rounded-full" style={{ backgroundColor: trackColor }} />
        <View
          className="absolute h-[4] rounded-full top-[7]"
          style={{ width: clamped * width, backgroundColor: valueColor }}
        />
        {barThumb ? (
          <View
            className="absolute w-[5] h-[18] rounded-[2] top-0"
            style={{ left: clamped * (width - 5), backgroundColor: valueColor }}
          />
        ) : (
          <View
            className="absolute w-[12] h-[12] rounded-full top-[3]"
            style={{ left: clamped * (width - 12), backgroundColor: valueColor }}
          />
        )}
      </View>
      {label !== undefined ? (
        <Text className="text-faint text-[11] font-bold tracking-wide">{label}</Text>
      ) : null}
    </View>
  );
}

export interface ParamSliderProps {
  /** Optional rendered hardware from @vsreact/core/hardware. */
  finish?: HardwareFinish;
  paramId: string;
  label?: string;
  width?: number;
  height?: number;
  vertical?: boolean;
  barThumb?: boolean;
  wheelSensitivity?: number;
}

/** A Slider bound to an APVTS parameter — double-click resets to the
    host's default, the wheel nudges, gestures stay automation-safe. */
export function ParamSlider({ paramId, label, ...rest }: ParamSliderProps) {
  const param = useParameter(paramId);

  return (
    <Slider
      value={param.value}
      label={label ?? param.name.toUpperCase()}
      defaultValue={param.defaultValue}
      onChange={param.set}
      onBegin={param.begin}
      onEnd={param.end}
      {...rest}
    />
  );
}

// ── Toggle ─────────────────────────────────────────────────────────────

export interface ToggleProps {
  /** Optional rendered hardware from @vsreact/core/hardware. */
  finish?: HardwareFinish;
  on: boolean;
  label?: string;
  /** Side captions, hardware style: <Toggle offLabel="OFF" onLabel="ON" />. */
  offLabel?: string;
  onLabel?: string;
  /** Track height; width is 1.8×. Default 22. */
  size?: number;
  disabled?: boolean;
  trackColor?: string;
  onColor?: string;
  thumbColor?: string;
  onChange: (on: boolean) => void;
}

/** A switch with a spring-animated thumb — bypass, on/off, A/B. */
export function Toggle({
  finish,
  on,
  label,
  offLabel,
  onLabel,
  size = 22,
  disabled,
  trackColor = skin().name === "classic" ? "#2A2F27" : skin().track,
  onColor = themeAccent(),
  thumbColor = skin().name === "classic" ? "#F4F4F5" : on ? skin().onAccent : skin().text,
  onChange,
}: ToggleProps) {
  finish ??= skin().finish;
  const square = skin().name === "neon" || skin().name === "blueprint";
  const radius = square ? skin().radius : size;
  const t = useSpring(!finish && on ? 1 : 0, { stiffness: 300, damping: 28 });
  const trackWidth = Math.round(size * 1.8);
  const thumb = size - 6;
  const travel = trackWidth - thumb - 6;

  return (
    <View className="items-center gap-2">
      <View className="flex-row items-center gap-2">
        {offLabel !== undefined ? (
          <Text
            className="text-[9] font-bold tracking-widest"
            style={{ color: on ? skin().faint : skin().text }}
          >
            {offLabel}
          </Text>
        ) : null}
        {finish ? (
          <View
            className={disabled ? "opacity-40" : "cursor-pointer"}
            style={{ width: size * 2.4, height: size * 2.4 }}
            {...pressable(() => onChange(!on), disabled)}
          >
            <Image className="absolute inset-0" style={{ objectFit: "fill" }} src={registerImage(on ? finish.on : finish.off)} />
          </View>
        ) : (
          <View
            className={`relative rounded-full ${disabled ? "opacity-40" : "cursor-pointer"}`}
            style={{ width: trackWidth, height: size, borderRadius: radius, backgroundColor: on ? onColor : trackColor }}
            {...pressable(() => onChange(!on), disabled)}
          >
            <View
              className="absolute rounded-full"
              style={{
                width: thumb,
                height: thumb,
                top: 3,
                left: 3 + clamp01(t) * travel,
                backgroundColor: thumbColor,
                borderRadius: Math.max(1, radius - 2),
              }}
            />
          </View>
        )}
        {onLabel !== undefined ? (
          <Text
            className="text-[9] font-bold tracking-widest"
            style={{ color: on ? skin().text : skin().faint }}
          >
            {onLabel}
          </Text>
        ) : null}
      </View>
      {label !== undefined ? (
        <Text className="text-faint text-[11] font-bold tracking-wide">{label}</Text>
      ) : null}
    </View>
  );
}

export interface ParamToggleProps {
  /** Optional rendered hardware from @vsreact/core/hardware. */
  finish?: HardwareFinish;
  paramId: string;
  label?: string;
  /** Hardware-style side captions, forwarded to Toggle. */
  offLabel?: string;
  onLabel?: string;
  size?: number;
  trackColor?: string;
  onColor?: string;
  thumbColor?: string;
}

/** A Toggle bound to a bool-style APVTS parameter (on = value ≥ 0.5). */
export function ParamToggle({ paramId, label, ...rest }: ParamToggleProps) {
  const param = useParameter(paramId);

  return (
    <Toggle
      on={param.value >= 0.5}
      label={label ?? param.name.toUpperCase()}
      onChange={(next) => {
        param.begin();
        param.set(next ? 1 : 0);
        param.end();
      }}
      {...rest}
    />
  );
}

// ── XYPad ──────────────────────────────────────────────────────────────

export interface XYPadProps {
  /** Normalized 0..1. */
  x: number;
  /** Normalized 0..1 — 1 is the TOP of the pad (drag up for more). */
  y: number;
  width?: number;
  height?: number;
  label?: string;
  disabled?: boolean;
  trackColor?: string;
  valueColor?: string;
  onChange: (x: number, y: number) => void;
  onBegin?: () => void;
  onEnd?: () => void;
}

/** A 2D drag pad with crosshair — filter cutoff/resonance, pan/depth… */
export function XYPad({
  x,
  y,
  width = 160,
  height = 160,
  label,
  disabled,
  trackColor = skin().name === "classic" ? "#161B17" : skin().screen,
  valueColor = skin().name === "classic" ? themeAccent() : skin().readout,
  onChange,
  onBegin,
  onEnd,
}: XYPadProps) {
  const start = useRef({ x: 0, y: 0 });
  const cxv = clamp01(x);
  const cyv = clamp01(y);
  const thumb = 14;
  const tx = cxv * (width - thumb);
  const ty = (1 - cyv) * (height - thumb);

  return (
    <View className="items-center gap-2">
      <View
        className={`relative rounded-lg overflow-hidden border ${disabled ? "opacity-40" : "cursor-pointer"}`}
        style={{ width, height, backgroundColor: trackColor, borderColor: skin().line, borderRadius: skin().radius }}
        onDragStart={
          disabled
            ? undefined
            : () => {
                start.current = { x: cxv, y: cyv };
                onBegin?.();
              }
        }
        onDrag={
          disabled
            ? undefined
            : (e) =>
                onChange(
                  clamp01(start.current.x + (e.controlDx ?? e.dx) / width),
                  clamp01(start.current.y - (e.controlDy ?? e.dy) / height),
                )
        }
        onDragEnd={disabled ? undefined : () => onEnd?.()}
        {...padNavigation(cxv, cyv, (nx, ny) => {
          onBegin?.();
          onChange(nx, ny);
          onEnd?.();
        }, disabled)}
      >
        {skin().name !== "classic" && <PadGrid color={skin().grid} />}
        <View
          className="absolute left-0 right-0 h-[1]"
          style={{ top: ty + thumb / 2, backgroundColor: valueColor, opacity: 0.35 }}
        />
        <View
          className="absolute top-0 bottom-0 w-[1]"
          style={{ left: tx + thumb / 2, backgroundColor: valueColor, opacity: 0.35 }}
        />
        <View
          className="absolute rounded-full"
          style={{ width: thumb, height: thumb, left: tx, top: ty, backgroundColor: valueColor, borderColor: trackColor, borderWidth: 2 }}
        />
      </View>
      {label !== undefined ? (
        <Text className="text-faint text-[11] font-bold tracking-wide">{label}</Text>
      ) : null}
    </View>
  );
}

export interface ParamXYPadProps {
  paramX: string;
  paramY: string;
  width?: number;
  height?: number;
  label?: string;
  trackColor?: string;
  valueColor?: string;
}

/** An XYPad driving two APVTS parameters at once. */
export function ParamXYPad({ paramX, paramY, label, ...rest }: ParamXYPadProps) {
  const px = useParameter(paramX);
  const py = useParameter(paramY);

  return (
    <XYPad
      x={px.value}
      y={py.value}
      label={label ?? `${px.name} / ${py.name}`.toUpperCase()}
      onChange={(nx, ny) => {
        px.set(nx);
        py.set(ny);
      }}
      onBegin={() => {
        px.begin();
        py.begin();
      }}
      onEnd={() => {
        px.end();
        py.end();
      }}
      {...rest}
    />
  );
}

// ── Segmented ──────────────────────────────────────────────────────────

export interface SegmentedProps {
  options: string[];
  index: number;
  label?: string;
  disabled?: boolean;
  trackColor?: string;
  activeColor?: string;
  textColor?: string;
  activeTextColor?: string;
  onChange: (index: number) => void;
}

/** A row of exclusive options — oscillator shapes, filter modes, A/B/C. */
export function Segmented({
  options,
  index,
  label,
  disabled,
  trackColor = skin().name === "classic" ? "#2A2F27" : skin().track,
  activeColor = themeAccent(),
  textColor = skin().muted,
  activeTextColor = skin().onAccent,
  onChange,
}: SegmentedProps) {
  const current = Math.min(options.length - 1, Math.max(0, index));
  const pick = (next: number) => { if (current !== next) onChange(next); };

  return (
    <View className="items-center gap-2">
      <View
        className={`flex-row rounded-lg p-[3] gap-[3] ${disabled ? "opacity-40" : ""}`}
        style={{ backgroundColor: trackColor, borderRadius: skin().radius }}
        {...choiceNavigation(current, options.length, onChange, disabled)}
      >
        {options.map((option, i) => (
          <View
            key={`${option}-${i}`}
            className={`px-3 py-[6] rounded-md ${disabled ? "" : "cursor-pointer hover:opacity-85 active:opacity-70"}`}
            style={{ backgroundColor: i === current ? activeColor : skin().panel, borderRadius: Math.max(1, skin().radius - 2), ...keyFace(i === current) }}
            onClick={disabled ? undefined : () => pick(i)}
          >
            <Text
              className="text-[11] font-bold tracking-wide"
              style={{ color: i === current ? activeTextColor : textColor }}
            >
              {option}
            </Text>
          </View>
        ))}
      </View>
      {label !== undefined ? (
        <Text className="text-faint text-[11] font-bold tracking-wide">{label}</Text>
      ) : null}
    </View>
  );
}

export interface ParamSegmentedProps {
  paramId: string;
  options: string[];
  label?: string;
  trackColor?: string;
  activeColor?: string;
  textColor?: string;
  activeTextColor?: string;
}

/** A Segmented bound to a choice-style APVTS parameter: the normalized
    value maps to an option index (index / (count − 1)). */
export function ParamSegmented({ paramId, options, label, ...rest }: ParamSegmentedProps) {
  const param = useParameter(paramId);
  const count = Math.max(1, options.length);
  const index = Math.round(param.value * (count - 1));

  return (
    <Segmented
      options={options}
      index={index}
      label={label ?? param.name.toUpperCase()}
      onChange={(i) => {
        param.begin();
        param.set(count <= 1 ? 0 : i / (count - 1));
        param.end();
      }}
      {...rest}
    />
  );
}

// ── GenericEditor ──────────────────────────────────────────────────────

export interface GenericEditorProps {
  /** Knobs per row. Default 4. */
  columns?: number;
  /** Knob diameter. Default 72. */
  size?: number;
  trackColor?: string;
  valueColor?: string;
}

/** One GenericEditor cell: knob + live value label + name. */
function GenericEditorKnob({
  paramId,
  size,
  trackColor,
  valueColor,
}: {
  paramId: string;
  size?: number;
  trackColor?: string;
  valueColor?: string;
}) {
  const param = useParameter(paramId);

  return (
    <View className="items-center gap-1" style={{ width: Math.max(76, (size ?? 72) + 8) }}>
      <Knob
        value={param.value}
        size={size}
        defaultValue={param.defaultValue}
        trackColor={trackColor}
        valueColor={valueColor}
        onChange={param.set}
        onBegin={param.begin}
        onEnd={param.end}
      />
      <Text className="text-text text-[11] font-bold">{param.text}</Text>
      <Text className="text-faint text-[10] text-center truncate font-bold tracking-wide">
        {param.name.toUpperCase()}
      </Text>
    </View>
  );
}

/** The zero-effort editor: one knob per APVTS parameter with a live
    value label and name under each, laid out in rows.
    `render(<GenericEditor />)` is a complete, working plugin UI. */
export function GenericEditor({ columns = 4, size = 72, trackColor, valueColor }: GenericEditorProps) {
  const params = useParameterList();

  const [bounds, measure] = useLayoutRect();
  const cellWidth = Math.max(76, size + 8);
  const fit = bounds ? Math.floor((bounds.width - 12) / (cellWidth + 20)) : columns;
  const count = Math.max(1, Math.min(Math.floor(columns), fit));
  const rows: (typeof params)[] = [];
  for (let i = 0; i < params.length; i += count)
    rows.push(params.slice(i, i + count));

  return (
    <View className="flex-1 items-center overflow-y-scroll gap-5 p-4" style={skin().name === "classic" ? undefined : { backgroundColor: skin().background }} onLayout={measure}>
      {!params.length && <Text className="text-muted text-[13]">No parameters available</Text>}
      {rows.map((row, index) => (
        <View key={index} className="flex-row gap-5">
          {row.map((param) => (
            <GenericEditorKnob
              key={param.id}
              paramId={param.id}
              size={size}
              trackColor={trackColor}
              valueColor={valueColor}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

// ── Select ─────────────────────────────────────────────────────────────

export interface SelectProps {
  options: string[];
  index: number;
  /** Trigger width; the menu matches it. Default 160. */
  width?: number;
  label?: string;
  disabled?: boolean;
  trackColor?: string;
  menuColor?: string;
  activeColor?: string;
  textColor?: string;
  activeTextColor?: string;
  /** Menu scrolls beyond this height. Default 190. */
  maxMenuHeight?: number;
  onChange: (index: number) => void;
}

/** A dropdown that flips above its trigger near the bottom of the editor. */
export function Select({
  options,
  index,
  width = 160,
  label,
  disabled,
  trackColor = skin().name === "classic" ? "#2A2F27" : skin().track,
  menuColor = skin().panel,
  activeColor = themeAccent(),
  textColor = skin().text,
  activeTextColor = skin().onAccent,
  maxMenuHeight = 190,
  onChange,
}: SelectProps) {
  const [open, setOpen] = useState(false);
  const [rect, onLayout] = useLayoutRect();
  const overlay = useOverlay();
  const current = Math.min(options.length - 1, Math.max(0, index));
  const inactive = disabled || !options.length;
  const toggle = () => setOpen((v) => !v);

  useEffect(() => {
    if (!open || rect === null || inactive) {
      overlay.hide();
      if (inactive && open) setOpen(false);
      return;
    }

    overlay.show(
      <ChoiceMenu
        anchor={rect} options={options} current={current}
        onPick={(i) => { onChange(i); setOpen(false); }}
        onClose={() => setOpen(false)}
        maxHeight={maxMenuHeight} background={menuColor} accent={activeColor}
        text={textColor} selectedText={activeTextColor}
      />,
    );
  }, [open, rect, inactive, options, current, menuColor, activeColor, textColor, activeTextColor, maxMenuHeight, onChange]);

  return (
    <View className="items-center gap-2">
      <View
        className={`flex-row items-center justify-between rounded-lg border px-3 py-[8] ${
          inactive ? "opacity-40" : "cursor-pointer hover:opacity-85"
        }`}
        style={{ width, backgroundColor: trackColor, borderRadius: skin().radius, borderColor: open ? activeColor : skin().line, ...keyFace(open) }}
        onLayout={onLayout}
        onClick={inactive ? undefined : toggle}
        keyFilter="Enter| |ArrowUp|ArrowDown"
        onKeyDown={inactive ? undefined : ({ key }) => {
          if (key === "Enter" || key === " " || key === "ArrowDown" || key === "ArrowUp") toggle();
        }}
      >
        <Text className="flex-1 truncate text-[12] font-medium" style={{ color: textColor }}>
          {options[current] ?? "No options"}
        </Text>
        <Text className="text-[9]" style={{ color: textColor, opacity: 0.7 }}>
          {open ? "▲" : "▼"}
        </Text>
      </View>
      {label !== undefined ? (
        <Text className="text-faint text-[11] font-bold tracking-wide">{label}</Text>
      ) : null}
    </View>
  );
}

export interface ParamSelectProps {
  paramId: string;
  options: string[];
  width?: number;
  label?: string;
  trackColor?: string;
  menuColor?: string;
  activeColor?: string;
  textColor?: string;
  activeTextColor?: string;
  maxMenuHeight?: number;
}

/** A Select bound to a choice-style APVTS parameter (same value↔index
    mapping as ParamSegmented). */
export function ParamSelect({ paramId, options, label, ...rest }: ParamSelectProps) {
  const param = useParameter(paramId);
  const count = Math.max(1, options.length);
  const index = Math.round(param.value * (count - 1));

  return (
    <Select
      options={options}
      index={index}
      label={label ?? param.name.toUpperCase()}
      onChange={(i) => {
        param.begin();
        param.set(count <= 1 ? 0 : i / (count - 1));
        param.end();
      }}
      {...rest}
    />
  );
}
