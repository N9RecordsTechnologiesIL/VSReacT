// Synth controls with a vector ADSR envelope and performance wheels.

import { useEffect, useRef, useState } from "react";
import { arrowKeys, rangeNavigation, rangeKeys, sliderKeyTarget } from "./interaction";
import type { KeyEventPayload } from "./primitives";
import { Svg, SvgPath, View, Text } from "./primitives";
import { ResponsePlot } from "./responsePlot";
import { accentColor as themeAccent, skin } from "./theme";
import { useParameter } from "./parameters";

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export type ADSRKey = "attack" | "decay" | "sustain" | "release";

export interface ADSREnvelopeProps {
  /** All 0..1: times are a fraction of each stage's max width. */
  attack: number;
  decay: number;
  sustain: number;
  release: number;
  width?: number;
  height?: number;
  /** Set a column count for the stepped display. Defaults to a continuous trace. */
  columns?: number;
  disabled?: boolean;
  trackColor?: string;
  /** The filled envelope body. */
  color?: string;
  handleColor?: string;
  label?: string;
  onChange: (key: ADSRKey, value: number) => void;
  onBegin?: (key: ADSRKey) => void;
  onEnd?: (key: ADSRKey) => void;
}

/** The envelope level at x, piecewise over A → D → S plateau → R. */
export function adsrLevelAt(
  x: number,
  width: number,
  attack: number,
  decay: number,
  sustain: number,
  release: number,
): number {
  const segW = width * 0.27;
  const ax = attack * segW;
  const dw = decay * segW;
  const rw = release * segW;
  const rx = width - rw;

  if (x <= ax) return ax === 0 ? 1 : x / ax;
  if (x <= ax + dw) return 1 - (1 - sustain) * ((x - ax) / (dw || 1));
  if (x <= rx) return sustain;
  return rw === 0 ? 0 : Math.max(0, sustain * (1 - (x - rx) / rw));
}

/** The classic four-corner envelope editor: drag the attack peak, the
    decay/sustain corner (both axes), and the release corner. */
export function ADSREnvelope({
  attack,
  decay,
  sustain,
  release,
  width = 220,
  height = 96,
  columns,
  disabled,
  trackColor = skin().name === "classic" ? "#141714" : skin().screen,
  color = skin().name === "classic" ? themeAccent("66") : skin().readout.slice(0, 7) + "38",
  handleColor = skin().name === "classic" ? "#ECF2E8" : skin().readout,
  label,
  onChange,
  onBegin,
  onEnd,
}: ADSREnvelopeProps) {
  const t = skin();
  const start = useRef({ attack: 0, decay: 0, sustain: 0, release: 0 });

  const a = clamp01(attack);
  const d = clamp01(decay);
  const s = clamp01(sustain);
  const r = clamp01(release);

  const segW = width * 0.27;
  const HANDLE = 22;

  const handleProps = (keys: ADSRKey[], move: (dx: number, dy: number) => void) =>
    disabled
      ? {}
      : {
          keyFilter: arrowKeys,
          onKeyDown: (event: KeyEventPayload) => {
            const vertical = event.key === "ArrowUp" || event.key === "ArrowDown";
            const key = keys.length > 1 && vertical ? "sustain" : keys[0];
            const value = { attack: a, decay: d, sustain: s, release: r }[key];
            const sign = key === "release" && !vertical ? -1 : 1;
            const direction = event.key === "ArrowRight" || event.key === "ArrowUp" ? 1 : -1;
            onBegin?.(key);
            onChange(key, clamp01(value + sign * direction * (event.shift ? 0.001 : 0.01)));
            onEnd?.(key);
          },
          onDragStart: () => {
            start.current = { attack: a, decay: d, sustain: s, release: r };
            for (const key of keys) onBegin?.(key);
          },
          onDrag: (e: { dx: number; dy: number }) => move(e.dx, e.dy),
          onDragEnd: () => {
            for (const key of keys) onEnd?.(key);
          },
        };

  const dot = (left: number, top: number, keys: ADSRKey[], move: (dx: number, dy: number) => void) => (
    <View
      className={`absolute items-center justify-center ${disabled ? "" : "cursor-pointer"}`}
      style={{ left: left - HANDLE / 2, top: top - HANDLE / 2, width: HANDLE, height: HANDLE }}
      {...handleProps(keys, move)}
    >
      <View
        className="rounded-full border"
        style={{ width: 10, height: 10, backgroundColor: handleColor, borderColor: t.screen, borderWidth: 1.5 }}
      />
    </View>
  );

  const sustainY = 4 + (1 - s) * (height - 8);
  const line = `M 0 ${height-4} L ${a*segW} 4 L ${(a+d)*segW} ${sustainY} H ${width-r*segW} L ${width} ${height-4}`;
  const body = (
    <View
      className={`relative rounded overflow-hidden ${disabled ? "opacity-40" : ""}`}
      style={{ width, height, backgroundColor: trackColor, borderRadius: t.radius }}
    >
      {columns === undefined ? (
        <ResponsePlot width={width} height={height} base={height-4} line={line} color={color} />
      ) : (
        <View className="absolute inset-0 flex-row items-end px-[1]">
          {Array.from({ length: columns }, (_, i) => {
            const level = adsrLevelAt(((i + 0.5) / columns) * width, width, a, d, s, r);
            return (
              <View
                key={i}
                className="flex-1"
                style={{ height: Math.max(1, level * (height - 4)), backgroundColor: color }}
              />
            );
          })}
        </View>
      )}
      {dot(a * segW, 4, ["attack"], (dx) => onChange("attack", clamp01(start.current.attack + dx / segW)))}
      {dot(a * segW + d * segW, sustainY, ["decay", "sustain"], (dx, dy) => {
        onChange("decay", clamp01(start.current.decay + dx / segW));
        onChange("sustain", clamp01(start.current.sustain - dy / (height - 8)));
      })}
      {dot(width - r * segW, sustainY, ["release"], (dx) =>
        onChange("release", clamp01(start.current.release - dx / segW)),
      )}
    </View>
  );

  if (label === undefined) return body;

  return (
    <View className="items-center gap-2">
      {body}
      <Text className="text-faint text-[10] font-bold tracking-widest">{label}</Text>
    </View>
  );
}

export interface ParamADSREnvelopeProps {
  attackId: string;
  decayId: string;
  sustainId: string;
  releaseId: string;
  width?: number;
  height?: number;
  color?: string;
  label?: string;
}

/** An ADSREnvelope over four host parameters, gestures opened per
    handle (the decay/sustain corner drives both together). */
export function ParamADSREnvelope({
  attackId,
  decayId,
  sustainId,
  releaseId,
  ...visual
}: ParamADSREnvelopeProps) {
  const params = {
    attack: useParameter(attackId),
    decay: useParameter(decayId),
    sustain: useParameter(sustainId),
    release: useParameter(releaseId),
  };

  return (
    <ADSREnvelope
      attack={params.attack.value}
      decay={params.decay.value}
      sustain={params.sustain.value}
      release={params.release.value}
      onChange={(key, value) => params[key].set(value)}
      onBegin={(key) => params[key].begin()}
      onEnd={(key) => params[key].end()}
      {...visual}
    />
  );
}

/* ── wheels ─────────────────────────────────────────────────────────── */

const ribs = Array.from({ length: 26 }, (_, i) => `M 3 ${5 + i * 4} H 31`).join(" ");
const recesses = Array.from({ length: 26 }, (_, i) => `M 3 ${7 + i * 4} H 31`).join(" ");

interface WheelSkin {
  width?: number;
  height?: number;
  disabled?: boolean;
  trackColor?: string;
  thumbColor?: string;
  accentColor?: string;
  label?: string;
}

function WheelChrome({
  value01,
  width = 34,
  height = 110,
  disabled,
  trackColor = skin().name === "classic" ? "#141714" : skin().screen,
  thumbColor = skin().name === "classic" ? "#3A4038" : skin().physical ? "#282828" : skin().track,
  accentColor = skin().physical ? skin().readout : themeAccent(),
  label,
  centerMark,
  handlers,
}: WheelSkin & {
  /** Thumb position, 0 (bottom) .. 1 (top). */
  value01: number;
  centerMark?: boolean;
  handlers: Record<string, unknown>;
}) {
  const t = skin();
  const THUMB = Math.min(16, height / 2);
  const travel = Math.max(0, height - 4 - THUMB);

  const wheel = (
    <View
      className={`relative rounded-lg border overflow-hidden ${disabled ? "opacity-40" : "cursor-pointer"}`}
      style={{ width, height, backgroundColor: trackColor, borderColor: t.line, borderRadius: t.radius }}
      {...handlers}
    >
      {t.physical && (
        <Svg className="absolute inset-0" viewBox="0 0 34 110">
          <SvgPath d={ribs} fill="none" stroke="#FFFFFF32" strokeWidth={1} />
          <SvgPath d={recesses} fill="none" stroke="#00000080" strokeWidth={2} />
        </Svg>
      )}
      {centerMark ? (
        <View
          className="absolute left-0 right-0 h-[1]"
          style={{ top: height / 2, backgroundColor: t.grid }}
        />
      ) : null}
      <View
        className="absolute left-[2] right-[2] rounded"
        style={{
          top: 2 + (1 - clamp01(value01)) * travel, height: THUMB, backgroundColor: thumbColor,
          borderRadius: Math.min(3, t.radius),
          ...(t.physical ? {
            backgroundLayers: [{ gradientType: "linear", gradientStops: [
              { offset: 0, color: "#FFFFFF50" }, { offset: 0.22, color: "#FFFFFF26" },
              { offset: 0.44, color: "#FFFFFF00" }, { offset: 1, color: "#0000006B" },
            ] }],
          } : {}),
        }}
      >
        <View
          className="absolute left-[2] right-[2] rounded-full"
          style={{ top: THUMB / 2 - 1.25, height: 2.5, backgroundColor: accentColor }}
        />
      </View>
    </View>
  );

  if (label === undefined) return wheel;

  return (
    <View className="items-center gap-2">
      {wheel}
      <Text className="text-faint text-[10] font-bold tracking-widest">{label}</Text>
    </View>
  );
}

export interface PitchBendProps extends WheelSkin {
  /** Bend, −1..+1; fires continuously and again as the spring returns. */
  onChange?: (value: number) => void;
  /** Snap back to center on release. Default true. */
  springBack?: boolean;
}

/** The pitch wheel: drag up/down from center, springs back to 0 on
    release (momentary — it owns its own state). */
export function PitchBend({ onChange, springBack = true, ...skin }: PitchBendProps) {
  const [drag, setDrag] = useState<number | null>(null);
  const [position, setPosition] = useState(0);
  const value = drag ?? position;
  const lastPosition = useRef(0);
  if (drag !== null) lastPosition.current = drag;

  // Start the spring from the actual release point. Running a second
  // hidden spring during drag wasted frames and jumped on fast releases.
  const released = drag === null;
  useEffect(() => {
    if (!released || !springBack || lastPosition.current === 0) return;
    const start = lastPosition.current;
    const at = Date.now();
    const id = setInterval(() => {
      const elapsed = Date.now() - at;
      const t = elapsed / 30;
      const next = elapsed >= 300 ? 0 : start * (1 + t) * Math.exp(-t);
      if (next === 0) clearInterval(id);
      lastPosition.current = next;
      setPosition(next);
    }, 16);
    return () => clearInterval(id);
  }, [released, springBack]);

  const release = () => {
    if (!springBack) return;
    setPosition(lastPosition.current);
    setDrag(null);
  };
  useEffect(() => {
    if (skin.disabled) release();
  }, [skin.disabled, springBack]);

  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  useEffect(() => {
    onChangeRef.current?.(value);
  }, [value]);

  const startValue = useRef(0);
  const height = skin.height ?? 110;

  const handlers = skin.disabled
    ? {}
    : {
        onDragStart: () => {
          startValue.current = value;
          setDrag(startValue.current);
        },
        onDrag: (e: { dy: number }) =>
          setDrag(Math.min(1, Math.max(-1, startValue.current - e.dy / (height / 2)))),
        onDragEnd: release,
        keyFilter: rangeKeys + "|0",
        onKeyDown: (e: KeyEventPayload) => {
          const next = e.key === "0" ? 0.5 : sliderKeyTarget((value + 1) / 2, e);
          if (next !== null) setDrag(next * 2 - 1);
        },
        onKeyUp: release,
        onBlur: release,
      };

  return <WheelChrome value01={(value + 1) / 2} centerMark handlers={handlers} {...skin} />;
}

export interface ModWheelProps extends WheelSkin {
  /** 0..1, controlled — mod wheels stay where you leave them. */
  value: number;
  onChange: (value: number) => void;
  onBegin?: () => void;
  onEnd?: () => void;
}

/** The mod wheel: a vertical strip that holds its position. */
export function ModWheel({ value, onChange, onBegin, onEnd, ...skin }: ModWheelProps) {
  const startValue = useRef(0);
  const height = skin.height ?? 110;

  const handlers = skin.disabled
    ? {}
    : {
        onDragStart: () => {
          startValue.current = clamp01(value);
          onBegin?.();
        },
        onDrag: (e: { dy: number }) => onChange(clamp01(startValue.current - e.dy / Math.max(1, height - 20))),
        onDragEnd: () => onEnd?.(),
        ...rangeNavigation(value, (next) => {
          onBegin?.();
          onChange(next);
          onEnd?.();
        }),
      };

  return <WheelChrome value01={clamp01(value)} handlers={handlers} {...skin} />;
}

export interface ParamModWheelProps extends WheelSkin {
  paramId: string;
}

/** A ModWheel bound to a host parameter. */
export function ParamModWheel({ paramId, ...skin }: ParamModWheelProps) {
  const param = useParameter(paramId);

  return (
    <ModWheel
      value={param.value}
      onChange={param.set}
      onBegin={param.begin}
      onEnd={param.end}
      label={skin.label ?? param.name.toUpperCase()}
      {...skin}
    />
  );
}

export interface ParamPitchBendProps extends WheelSkin {
  /** A 0..1 host parameter with 0.5 center. */
  paramId: string;
}

/** A PitchBend writing 0.5 ± bend/2 to a host parameter; release closes
    the gesture at dead center. Host automation updates the visual wheel. */
export function ParamPitchBend({ paramId, ...skin }: ParamPitchBendProps) {
  const param = useParameter(paramId);
  const active = useRef(false);
  const start = useRef(0.5);
  const height = skin.height ?? 110;
  const begin = () => {
    if (active.current) return;
    active.current = true;
    start.current = param.value;
    param.begin();
  };
  const release = () => {
    if (!active.current) return;
    active.current = false;
    param.set(0.5);
    param.end();
  };
  // A release over the centre still closes exactly once. Never open a
  // gesture in response to host automation, or leave a note bent on blur.
  useEffect(() => release, [paramId, skin.disabled]);

  const handlers = skin.disabled ? {} : {
    onDragStart: begin,
    onDrag: ({ dy }: { dy: number }) => param.set(clamp01(start.current - dy / Math.max(1, height))),
    onDragEnd: release,
    keyFilter: rangeKeys + "|0",
    onKeyDown: (e: KeyEventPayload) => {
      const next = e.key === "0" ? 0.5 : sliderKeyTarget(param.value, e);
      if (next === null) return;
      begin();
      param.set(next);
    },
    onKeyUp: release,
    onBlur: release,
  };
  return <WheelChrome value01={param.value} centerMark handlers={handlers} {...skin} />;
}
