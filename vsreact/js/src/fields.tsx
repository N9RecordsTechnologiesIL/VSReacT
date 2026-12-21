// Field controls — the number box, checkbox, and radio group. Settings
// panels and fine-value entry, with the same DAW conventions as the
// knobs: drag, wheel, double-click reset, automation-safe Param twins.

import { useEffect, useRef } from "react";
import { pressable, choiceNavigation, rangeKeys } from "./interaction";
import { View, Text, Svg, SvgPath } from "./primitives";
import { capColor, keyFace, screenWell } from "./button";
import { accentColor as themeAccent, skin } from "./theme";
import { useParameter } from "./parameters";

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** Snap onto the step grid without float dust. */
export function snapToStep(value: number, step: number, min: number): number {
  if (!Number.isFinite(step) || step <= 0) return value;
  const steps = Math.round((value - min) / step);
  return Number((min + steps * step).toPrecision(12));
}

export interface NumberBoxProps {
  value: number;
  min?: number;
  max?: number;
  /** Value change per step; drags move ~a step per 4px. Default 1. */
  step?: number;
  /** Default: trim to 2 decimals, or use higher precision for finer steps. */
  format?: (value: number) => string;
  label?: string;
  width?: number;
  /** Add minus and plus keys outside the numeric display. */
  steppers?: boolean;
  disabled?: boolean;
  /** Double-click resets to this. */
  defaultValue?: number;
  trackColor?: string;
  textColor?: string;
  onChange: (value: number) => void;
  onBegin?: () => void;
  onEnd?: () => void;
}

/** The draggable number — BPM, milliseconds, semitones. Drag vertically,
    wheel to step, double-click to reset. */
export function NumberBox({
  value,
  min = 0,
  max = 100,
  step: requestedStep = 1,
  format,
  label,
  width = 84,
  steppers,
  disabled,
  defaultValue,
  trackColor,
  textColor,
  onChange,
  onBegin,
  onEnd,
}: NumberBoxProps) {
  const s = skin();
  const themed = s.name !== "classic";
  const step = Number.isFinite(requestedStep) && requestedStep > 0 ? requestedStep : 1;
  const drag = useRef<{ start: number; last: number; end?: () => void } | null>(null);
  const clamped = clamp(value, min, max);

  const finishDrag = () => {
    const gesture = drag.current;
    drag.current = null;
    gesture?.end?.();
  };
  // The host must receive the end event even when a tab closes mid-gesture.
  useEffect(() => finishDrag, [disabled]);

  const quantize = (raw: number) => raw >= max || raw <= min
    ? clamp(raw, min, max)
    : clamp(snapToStep(raw, step, min), min, max);
  const nudge = (raw: number, reset = false) => {
    // Endpoint and host-default values may not land on the step grid.
    const next = reset ? clamp(raw, min, max) : quantize(raw);
    if (next === clamped && !reset) return;
    if (drag.current) {
      drag.current.last = next;
      onChange(next);
      return;
    }
    onBegin?.();
    try {
      onChange(next);
    } finally {
      onEnd?.();
    }
  };

  const stepper = (direction: number) => {
    const inactive = disabled || (direction < 0 ? clamped <= min : clamped >= max);
    return (
      <View
        className={`items-center justify-center border ${inactive ? "opacity-40" : "cursor-pointer hover:opacity-85 active:translate-y-[1]"}`}
        style={{
          width: 28, height: 30, borderRadius: Math.min(s.radius, 8),
          backgroundColor: capColor(), borderColor: s.line, ...keyFace(false),
        }}
        {...pressable(() => nudge(clamped + direction * step), inactive)}
      >
        <Text className="text-[17] font-bold" style={{ color: s.name === "instrument" ? "#29231f" : s.text }}>
          {direction < 0 ? "−" : "+"}
        </Text>
      </View>
    );
  };

  const display = (
      <View
        className={`items-center rounded-lg border px-2 py-[7] ${disabled ? "opacity-40" : "cursor-pointer hover:border-accent"}`}
        style={{
          width, backgroundColor: trackColor ?? (themed ? s.screen : "#2A2F27"),
          ...(themed ? { borderRadius: s.radius, ...screenWell() } : { borderColor: "#00000055" }),
        }}
        keyFilter={defaultValue === undefined ? rangeKeys : rangeKeys + "|0"}
        onKeyDown={disabled ? undefined : ({ key }) => {
          switch (key) {
            case "ArrowRight":
            case "ArrowUp": nudge(clamped + step); break;
            case "ArrowLeft":
            case "ArrowDown": nudge(clamped - step); break;
            case "PageUp": nudge(clamped + step * 10); break;
            case "PageDown": nudge(clamped - step * 10); break;
            case "Home": nudge(min); break;
            case "End": nudge(max); break;
            case "0": if (defaultValue !== undefined) nudge(defaultValue, true); break;
          }
        }}
        onDragStart={
          disabled
            ? undefined
            : () => {
                finishDrag();
                drag.current = { start: clamped, last: clamped, end: onEnd };
                onBegin?.();
              }
        }
        onDrag={disabled ? undefined : (e) => {
          const gesture = drag.current;
          if (!gesture) return;
          const next = quantize(gesture.start - (e.dy * step) / 4);
          if (gesture.last !== next) {
            gesture.last = next;
            onChange(next);
          }
        }}
        onDragEnd={disabled ? undefined : finishDrag}
        onDoubleClick={
          disabled || defaultValue === undefined ? undefined : () => nudge(defaultValue, true)
        }
        onWheel={
          disabled ? undefined : (e) => e.dy !== 0 && nudge(clamped + (e.dy > 0 ? step : -step))
        }
      >
        <Text
          className={themed ? "font-mono text-[14] font-bold truncate" : "text-[13] font-bold truncate"}
          style={{ color: textColor ?? (themed ? s.readout : "#ECF2E8") }}
        >
          {format ? format(clamped) : String(step < 0.01 ? Number(clamped.toPrecision(10)) : Math.round(clamped * 100) / 100)}
        </Text>
      </View>
  );

  return (
    <View className="items-center gap-2">
      {steppers ? (
        <View className="flex-row items-center gap-[6]">
          {stepper(-1)}
          {display}
          {stepper(1)}
        </View>
      ) : display}
      {label !== undefined ? (
        <Text className="text-faint text-[10] font-bold tracking-widest">{label}</Text>
      ) : null}
    </View>
  );
}

export interface ParamNumberBoxProps {
  paramId: string;
  label?: string;
  width?: number;
  steppers?: boolean;
  /** Normalized step per wheel notch / drag unit. Default 0.01. */
  step?: number;
}

/** A NumberBox over a host parameter: shows the host's formatted text,
    drags the normalized value, double-click resets to the default. */
export function ParamNumberBox({ paramId, label, width, steppers, step = 0.01 }: ParamNumberBoxProps) {
  const param = useParameter(paramId);

  return (
    <NumberBox
      key={paramId}
      steppers={steppers}
      value={param.value}
      min={0}
      max={1}
      step={step}
      format={() => param.text}
      label={label ?? param.name.toUpperCase()}
      width={width}
      defaultValue={param.defaultValue}
      onChange={param.set}
      onBegin={param.begin}
      onEnd={param.end}
    />
  );
}

export interface CheckboxProps {
  checked: boolean;
  label?: string;
  disabled?: boolean;
  /** Box edge length. Default 16. */
  size?: number;
  accentColor?: string;
  boxColor?: string;
  textColor?: string;
  onChange: (checked: boolean) => void;
}

/** A checkbox row — settings panels, option lists. */
export function Checkbox({
  checked,
  label,
  disabled,
  size = 16,
  accentColor = themeAccent(),
  boxColor,
  textColor,
  onChange,
}: CheckboxProps) {
  const s = skin();
  const themed = s.name !== "classic";
  const signal = accentColor === s.accent ? s.readout : accentColor;
  return (
    <View
      className={`flex-row items-center gap-2 ${disabled ? "opacity-40" : "cursor-pointer"}`}
      {...pressable(() => onChange(!checked), disabled)}
    >
      <View
        className="items-center justify-center rounded-[4] border"
        style={{
          width: size,
          height: size,
          borderRadius: themed ? Math.min(size * 0.27, s.radius) : 4,
          backgroundColor: checked ? (s.physical ? s.screen : accentColor) : boxColor ?? (themed ? capColor() : "#2A2F27"),
          borderColor: themed ? checked ? accentColor : s.faint : "#00000066",
          ...keyFace(checked),
        }}
      >
        {checked ? (
          <Svg viewBox="0 0 20 20" style={{ width: size * 0.91, height: size * 0.91 }}>
            <SvgPath d="M 4 10 L 8 14 L 16 5" fill="none"
              stroke={s.physical ? signal : s.onAccent} strokeWidth={2.7} strokeJoin="round" strokeCap="round" />
          </Svg>
        ) : null}
      </View>
      {label !== undefined ? (
        <Text className="text-[12]" style={{ color: textColor ?? (themed ? s.text : "#d4d4d8") }}>
          {label}
        </Text>
      ) : null}
    </View>
  );
}

export interface ParamCheckboxProps {
  paramId: string;
  label?: string;
  size?: number;
  accentColor?: string;
}

/** A Checkbox bound to a bool-style parameter (checked = value ≥ 0.5). */
export function ParamCheckbox({ paramId, label, ...rest }: ParamCheckboxProps) {
  const param = useParameter(paramId);

  return (
    <Checkbox
      checked={param.value >= 0.5}
      label={label ?? param.name}
      onChange={(next) => {
        param.begin();
        param.set(next ? 1 : 0);
        param.end();
      }}
      {...rest}
    />
  );
}

export interface RadioGroupProps {
  options: string[];
  index: number;
  disabled?: boolean;
  /** Row spacing. Default 8. */
  gap?: number;
  /** Arrange the switches in a horizontal strip with labels beneath. */
  horizontal?: boolean;
  accentColor?: string;
  dotColor?: string;
  textColor?: string;
  activeTextColor?: string;
  onChange: (index: number) => void;
}

/** Exclusive options with dots, shown vertically by default. */
export function RadioGroup({
  options,
  index,
  disabled,
  gap = 8,
  horizontal,
  accentColor = themeAccent(),
  dotColor,
  textColor,
  activeTextColor,
  onChange,
}: RadioGroupProps) {
  const s = skin();
  const themed = s.name !== "classic";
  const current = Math.min(options.length - 1, Math.max(0, Math.round(index)));
  const diameter = horizontal ? 26 : 15;
  const signal = s.physical && accentColor === s.accent ? s.readout : accentColor;
  const select = (i: number) => { if (i !== current) onChange(i); };

  return (
    <View
      className={disabled ? "opacity-40" : ""}
      style={horizontal ? { flexDirection: "row", columnGap: gap } : { rowGap: gap }}
      {...choiceNavigation(current, options.length, select, disabled)}
    >
      {options.map((option, i) => (
        <View
          key={`${option}-${i}`}
          className={`${horizontal ? "p-1" : "flex-row"} items-center gap-2 rounded ${disabled ? "" : "cursor-pointer hover:bg-accent/10"}`}
          onClick={disabled ? undefined : () => select(i)}
        >
          <View
            className="items-center justify-center rounded-full border"
            style={{
              width: diameter, height: diameter,
              backgroundColor: dotColor ?? (themed ? s.physical && current === i ? s.screen : capColor() : "#2A2F27"),
              borderColor: themed ? i === current ? accentColor : s.faint : "#00000066",
              ...keyFace(i === current),
            }}
          >
            {i === current ? (
              <View
                className="rounded-full"
                style={{
                  width: horizontal ? 14 : 7, height: horizontal ? 14 : 7,
                  backgroundColor: signal,
                  ...(s.physical ? {
                    gradientType: "radial", gradientFrom: "#ffffff", gradientVia: signal, gradientTo: "#381911",
                  } : {}),
                }}
              />
            ) : null}
          </View>
          <Text className={horizontal ? "text-[11] font-bold tracking-wide" : "text-[12]"}
            style={{ color: i === current ? activeTextColor ?? s.text : textColor ?? (themed ? s.muted : "#a1a1aa") }}>
            {option}
          </Text>
        </View>
      ))}
    </View>
  );
}

export interface ParamRadioGroupProps {
  paramId: string;
  options: string[];
  gap?: number;
  horizontal?: boolean;
  accentColor?: string;
}

/** A RadioGroup bound to a choice-style parameter (value ↔ index, like
    ParamSegmented). */
export function ParamRadioGroup({ paramId, options, ...rest }: ParamRadioGroupProps) {
  const param = useParameter(paramId);
  const count = Math.max(1, options.length);
  const index = Math.round(param.value * (count - 1));

  return (
    <RadioGroup
      options={options}
      index={index}
      onChange={(i) => {
        param.begin();
        param.set(count <= 1 ? 0 : i / (count - 1));
        param.end();
      }}
      {...rest}
    />
  );
}
